"""A user who may create but not submit Sales Invoices holds sales; someone else completes them.

The site's own submit permission decides it - there is no setting. Before this, such a user got
a "missing access" banner, and Submit took the payment, wrote an invoice and left it Failed.
"""

from unittest.mock import patch

import frappe
from frappe.tests.utils import FrappeTestCase

from klik_pos.api import permission_health
from klik_pos.api.permission_health import get_permission_health
from klik_pos.api.pos_profile import get_pos_details
from klik_pos.api.sales_invoice import (
	queue_sales_invoice,
	retry_failed_sales_invoice,
	submit_draft_invoice,
)
from klik_pos.tests.test_opening_conflict import _profile, _user

USER = "klik-hold-only@example.com"


def _denying_submit():
	real = frappe.has_permission

	def fake(doctype=None, ptype="read", *args, **kwargs):
		if doctype == "Sales Invoice" and ptype == "submit":
			return False
		return real(doctype, ptype, *args, **kwargs)

	return patch.object(frappe, "has_permission", side_effect=fake)


def _submit_gaps(allow_holding):
	with (
		_denying_submit(),
		patch.object(
			permission_health,
			"get_current_pos_profile_lite",
			return_value=frappe._dict(allow_holding_invoices=allow_holding),
		),
	):
		missing = get_permission_health()["missing"]
	return [m for m in missing if m["doctype"] == "Sales Invoice" and m["permission"] == "submit"]


class TestHoldOnlyBanner(FrappeTestCase):
	def test_no_warning_where_the_till_holds_sales(self):
		self.assertEqual(_submit_gaps(1), [])

	def test_still_warned_where_the_till_cannot_hold(self):
		"""With holding off, the user really has no way to finish or hand over a sale."""
		self.assertEqual(len(_submit_gaps(0)), 1)

	def test_still_warned_when_no_till_resolves(self):
		with (
			_denying_submit(),
			patch.object(
				permission_health, "get_current_pos_profile_lite", side_effect=frappe.ValidationError
			),
		):
			missing = get_permission_health()["missing"]
		self.assertIn(("Sales Invoice", "submit"), {(m["doctype"], m["permission"]) for m in missing})


class TestTillKnowsWhoMaySubmit(FrappeTestCase):
	def test_the_till_is_told(self):
		profile = frappe.get_doc("POS Profile", _profile())
		with (
			patch("klik_pos.api.pos_profile.get_current_pos_opening_entry", return_value=None),
			patch("klik_pos.api.pos_profile.get_current_pos_profile", return_value=profile),
		):
			self.assertEqual(get_pos_details()["can_submit_sales"], 1)
			with _denying_submit():
				self.assertEqual(get_pos_details()["can_submit_sales"], 0)


class TestServerRefusesBeforeWriting(FrappeTestCase):
	def setUp(self):
		self.before = frappe.db.count("Sales Invoice")

	def tearDown(self):
		frappe.set_user("Administrator")

	def _assert_refused(self, result):
		self.assertFalse(result["success"])
		message = str(result.get("message") or result.get("error"))
		self.assertIn("Hold", message)
		self.assertEqual(message.count("To fix:"), 1, message)
		self.assertEqual(frappe.db.count("Sales Invoice"), self.before)

	def test_checkout(self):
		with _denying_submit():
			self._assert_refused(
				queue_sales_invoice({"customer": {"id": "x"}, "items": [{"id": "x", "quantity": 1}]})
			)

	def test_a_real_role_without_submit_is_refused(self):
		"""No patching: a role-less user holds no submit right, by the permission engine itself."""
		_user(USER)
		frappe.get_doc("User", USER).set("roles", [])
		frappe.db.delete("Has Role", {"parent": USER})
		frappe.clear_cache(user=USER)
		frappe.set_user(USER)
		self._assert_refused(
			queue_sales_invoice({"customer": {"id": "x"}, "items": [{"id": "x", "quantity": 1}]})
		)

	def test_draft_submit_is_refused_before_the_draft_is_read(self):
		with _denying_submit():
			self._assert_refused(submit_draft_invoice(invoice_id="NO-SUCH-INVOICE"))

	def test_retry_is_refused_before_the_draft_is_read(self):
		with _denying_submit():
			self._assert_refused(retry_failed_sales_invoice("NO-SUCH-INVOICE"))
