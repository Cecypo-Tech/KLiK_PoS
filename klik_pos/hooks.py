app_name = "klik_pos"
app_title = "KLiK PoS"
app_publisher = "Beveren Sooftware Inc"
app_description = "KLiK PoS: A Modern Point of Sale for your Business"
app_email = "info@beverensoftware.com"
app_license = "mit"

# Apps
# ------------------

# required_apps = []

# Each item in the list will be shown as an app in the apps page
# add_to_apps_screen = [
# 	{
# 		"name": "klik_pos",
# 		"logo": "/assets/klik_pos/logo.png",
# 		"title": "KLiK PoS",
# 		"route": "/klik_pos",
# 		"has_permission": "klik_pos.api.permission.has_app_permission"
# 	}
# ]


add_to_apps_screen = [
	{
		"name": "klik_pos",
		"logo": "/assets/klik_pos/klik_spa/bev_logo.jpeg",
		"title": "KLiK PoS",
		"route": "/klik_pos",
	}
]

# Held orders a till blocks from printing: see overrides/sales_order.py.
has_permission = {"Sales Order": "klik_pos.overrides.sales_order.held_order_print_permission"}

doc_events = {
	# Walk-in Tax ID -> tax_id on every save (setup/walkin_fields.py, overrides/walkin_tax_id.py).
	"Quotation": {"validate": "klik_pos.overrides.walkin_tax_id.sync_walkin_tax_id"},
	"Delivery Note": {"validate": "klik_pos.overrides.walkin_tax_id.sync_walkin_tax_id"},
	"Sales Order": {
		"validate": "klik_pos.overrides.walkin_tax_id.sync_walkin_tax_id",
		"before_validate": "klik_pos.overrides.loss_of_sale.before_validate_order",
		"before_submit": "klik_pos.overrides.sales_order.refuse_submitting_a_paid_mpesa_order",
		"before_print": "klik_pos.overrides.sales_order.refuse_printing_a_held_order",
	},
	"Sales Invoice": {
		"before_insert": "klik_pos.overrides.sales_invoice.set_sale_type",
		"validate": [
			"klik_pos.overrides.walkin_tax_id.sync_walkin_tax_id",
			"klik_pos.overrides.quotation_link.validate_quote_link",
		],
		"on_submit": "klik_pos.overrides.quotation_link.on_submit_quote_link",
		"on_cancel": "klik_pos.overrides.quotation_link.on_cancel_quote_link",
		"before_validate": "klik_pos.overrides.loss_of_sale.before_validate",
		# Cash sales' full-payment check is the opt-in Server Script
		# "Sales Invoice - Cash Requires Payment" (patches/v16_0/cash_sale_payment_server_script).
		"before_submit": "klik_pos.overrides.sales_invoice.validate_sales_person_on_submit",
		# "before_save": [
		# 	"klik_pos.api.sales_invoice.sync_return_payments_before_save",
		# ],
	},
	"POS Opening Entry": {
		"validate": [
			"klik_pos.api.pos_entry.validate_opening_entry",
		],
		"on_submit": "klik_pos.api.pos_entry.remember_opened_shift",
		"after_delete": "klik_pos.klik_pos.utils.forget_deleted_shift",
	},
	"POS Closing Entry": {
		"validate": [
			"klik_pos.api.pos_entry.validate_closing_entry",
		],
	},
	"POS Profile": {
		"validate": [
			"klik_pos.overrides.pos_profile.remove_duplicate_sales_persons",
			"klik_pos.overrides.pos_profile.warn_change_account_mismatch",
		],
	},
	# Owned by frappe_mpsa_payments; the handler is a no-op where that app, or the field it
	# guards, is absent. Cancelling a consumed receipt would cancel the Payment Entry it
	# points at and un-pay a live invoice.
	"Mpesa C2B Payment Register": {
		"before_cancel": "klik_pos.overrides.mpesa_register.refuse_cancel_while_invoice_live"
	},
}

extend_doctype_class = {
	"Sales Invoice": "klik_pos.api.sales_invoice.CustomSalesInvoice",
	"POS Opening Entry": "klik_pos.api.pos_entry.KlikPOSOpeningEntry",
	"Stock Reservation Entry": "klik_pos.overrides.stock_reservation_entry.KlikStockReservationEntry",
}

# Migration hooks
before_migrate = [
	"klik_pos.setup.install.ensure_sales_invoice_reserve_stock_field",
	"klik_pos.setup.pos_opening_entry_links.ensure_pos_opening_entry_links",
]

fixtures = [
	{
		"doctype": "Property Setter",
		"filters": [
			[
				"module",
				"=",
				"KLiK PoS",
			]
		],
	},
]
# Includes in <head>
# ------------------

# include js, css files in header of desk.html
# app_include_css = "/assets/klik_pos/css/klik_pos.css"
# app_include_js = "/assets/klik_pos/js/klik_pos.js"

# include js, css files in header of web template
# web_include_css = "/assets/klik_pos/css/klik_pos.css"
# web_include_js = "/assets/klik_pos/js/klik_pos.js"

# include custom scss in every website theme (without file extension ".scss")
# website_theme_scss = "klik_pos/public/scss/website"

# include js, css files in header of web form
# webform_include_js = {"doctype": "public/js/doctype.js"}
# webform_include_css = {"doctype": "public/css/doctype.css"}

# include js in page
# page_js = {"page" : "public/js/file.js"}

# include js in doctype views
doctype_js = {
	"Sales Invoice": "public/js/sales_invoice.js",
	"Company": "public/js/company.js",
	"Sales Person": "public/js/sales_person.js",
	"POS Profile": "public/js/pos_profile.js",
}
# Add a button to Company to create random customers (client-side will call the whitelisted method)
doctype_js.update({"Company": "public/js/company.js"})
# doctype_list_js = {"doctype" : "public/js/doctype_list.js"}
# doctype_tree_js = {"doctype" : "public/js/doctype_tree.js"}
# doctype_calendar_js = {"doctype" : "public/js/doctype_calendar.js"}

# Svg Icons
# ------------------
# include app icons in desk
# app_include_icons = "klik_pos/public/icons.svg"

# Home Pages
# ----------

# application home page (will override Website Settings)
# home_page = "login"

# website user home page (by Role)
# role_home_page = {
# 	"Role": "home_page"
# }

# Generators
# ----------

# automatically create page for each record of this doctype
# website_generators = ["Web Page"]

# Jinja
# ----------

# add methods and filters to jinja environment
jinja = {
	"methods": [
		"klik_pos.z_report.z_report_escpos",
		"klik_pos.z_report.z_report_html",
	],
}

# Installation
# ------------

before_install = "klik_pos.setup.install.before_install"
after_install = [
	"klik_pos.setup.install.ensure_stock_reservation_is_enabled",
	"klik_pos.utils.ensure_pos_only_role",
	"klik_pos.setup.pos_profile_fields.ensure_pos_profile_feature_fields",
	"klik_pos.setup.quote_fields.ensure_quote_fields",
	"klik_pos.setup.company_fields.ensure_company_fields",
	"klik_pos.patches.v16_0.add_item_listing_indexes.execute",
	"klik_pos.patches.v16_0.add_receipt_number_indexes.execute",
]
after_migrate = [
	"klik_pos.utils.ensure_pos_only_role",
	"klik_pos.setup.pos_profile_fields.ensure_pos_profile_feature_fields",
	"klik_pos.setup.quote_fields.ensure_quote_fields",
	"klik_pos.setup.company_fields.ensure_company_fields",
	# Idempotent; the stamped column may arrive with frappe_mpsa_payments after klik.
	"klik_pos.patches.v16_0.add_receipt_number_indexes.execute",
]

# Uninstallation
# ------------

# before_uninstall = "klik_pos.uninstall.before_uninstall"
# after_uninstall = "klik_pos.uninstall.after_uninstall"

# Integration Setup
# ------------------
# To set up dependencies/integrations with other apps
# Name of the app being installed is passed as an argument

# before_app_install = "klik_pos.utils.before_app_install"
# after_app_install = "klik_pos.utils.after_app_install"

# Integration Cleanup
# -------------------
# To clean up dependencies/integrations with other apps
# Name of the app being uninstalled is passed as an argument

# before_app_uninstall = "klik_pos.utils.before_app_uninstall"
# after_app_uninstall = "klik_pos.utils.after_app_uninstall"

# Desk Notifications
# ------------------
# See frappe.core.notifications.get_notification_config

# notification_config = "klik_pos.notifications.get_notification_config"

# Permissions
# -----------
# Permissions evaluated in scripted ways

# permission_query_conditions = {
# 	"Event": "frappe.desk.doctype.event.event.get_permission_query_conditions",
# }
#
# has_permission = {
# 	"Event": "frappe.desk.doctype.event.event.has_permission",
# }

# DocType Class
# ---------------
# Override standard doctype classes

# override_doctype_class = {
# 	"ToDo": "custom_app.overrides.CustomToDo"
# }

# Document Events
# ---------------
# Hook on document methods and events

# doc_events = {
# 	"*": {
# 		"on_update": "method",
# 		"on_cancel": "method",
# 		"on_trash": "method"
# 	}
# }

# Scheduled Tasks
# ---------------

# scheduler_events = {
# 	"all": [
# 		"klik_pos.tasks.all"
# 	],
# 	"daily": [
# 		"klik_pos.tasks.daily"
# 	],
# 	"hourly": [
# 		"klik_pos.tasks.hourly"
# 	],
# 	"weekly": [
# 		"klik_pos.tasks.weekly"
# 	],
# 	"monthly": [
# 		"klik_pos.tasks.monthly"
# 	],
# }

# Testing
# -------

# before_tests = "klik_pos.install.before_tests"

# Overriding Methods
# ------------------------------
#
override_whitelisted_methods = {
	# The desk's closing form sums payment rows only, so a shift's M-Pesa - which lives on
	# Payment Entries now - showed as 0. The wrapper adds those entries back.
	"erpnext.accounts.doctype.pos_closing_entry.pos_closing_entry.get_invoices": "klik_pos.overrides.pos_closing_entry.get_invoices"
}
#
# each overriding function accepts a `data` argument;
# generated from the base implementation of the doctype dashboard,
# along with any modifications made in other Frappe apps
# override_doctype_dashboards = {
# 	"Task": "klik_pos.task.get_dashboard_data"
# }

# exempt linked doctypes from being automatically cancelled
#
# auto_cancel_exempted_doctypes = ["Auto Repeat"]

# Ignore links to specified DocTypes when deleting documents
# -----------------------------------------------------------

# ignore_links_on_delete = ["Communication", "ToDo"]

# Request Events
# ----------------
before_request = ["klik_pos.utils.before_request"]
# after_request = ["klik_pos.utils.after_request"]

# Job Events
# ----------
# before_job = ["klik_pos.utils.before_job"]
# after_job = ["klik_pos.utils.after_job"]

# User Data Protection
# --------------------

# user_data_fields = [
# 	{
# 		"doctype": "{doctype_1}",
# 		"filter_by": "{filter_by}",
# 		"redact_fields": ["{field_1}", "{field_2}"],
# 		"partial": 1,
# 	},
# 	{
# 		"doctype": "{doctype_2}",
# 		"filter_by": "{filter_by}",
# 		"partial": 1,
# 	},
# 	{
# 		"doctype": "{doctype_3}",
# 		"strict": False,
# 	},
# 	{
# 		"doctype": "{doctype_4}"
# 	}
# ]

# Authentication and authorization
# --------------------------------

# auth_hooks = [
# 	"klik_pos.auth.validate"
# ]

# Automatically update python controller files with type annotations for this app.
# export_python_type_annotations = True

# default_log_clearing_doctypes = {
# 	"Logging DocType Name": 30  # days to retain logs
# }


website_route_rules = [
	{"from_route": "/klik_pos/<path:app_path>", "to_route": "klik_spa"},
	{"from_route": "/klik_pos", "to_route": "klik_spa"},
]
