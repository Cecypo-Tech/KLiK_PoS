from frappe.custom.doctype.custom_field.custom_field import create_custom_fields

COMPANY_FIELDS = {
	"Company": [
		{
			"fieldname": "custom_z_report_show_profit",
			"label": "Show Gross Profit on Z Report",
			"fieldtype": "Check",
			"default": "0",
			"insert_after": "total_monthly_sales",
			"description": "Adds the estimated gross profit to the Z Report page. Everyone who can open the page sees it.",
			"module": "KLiK PoS",
		},
	],
}


def ensure_company_fields():
	create_custom_fields(COMPANY_FIELDS, update=True)
