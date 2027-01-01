"""A deploy must leave Stock Settings alone: a site selling below zero turns Stock Reservation
off (ERPNext refuses both), and every migrate used to turn it back on."""

import unittest
from unittest.mock import patch

from klik_pos import hooks
from klik_pos.setup import install

ENSURE = "klik_pos.setup.install.ensure_stock_reservation_is_enabled"


class TestStockReservationSetting(unittest.TestCase):
	def test_only_a_new_install_turns_it_on(self):
		self.assertNotIn(ENSURE, hooks.before_migrate + hooks.after_migrate)
		self.assertIn(ENSURE, hooks.after_install)

	def test_an_install_leaves_it_off_where_negative_stock_is_allowed(self):
		for negative, writes in ((1, 0), (0, 1)):
			settings = {"enable_stock_reservation": 0, "allow_negative_stock": negative}
			with (
				patch.object(install.frappe.db, "get_single_value", side_effect=lambda _doctype, field: settings[field]),
				patch.object(install.frappe.db, "set_value") as set_value,
			):
				install.ensure_stock_reservation_is_enabled()
			self.assertEqual(set_value.call_count, writes)
