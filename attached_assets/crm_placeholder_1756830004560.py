
def add_record_to_crm(data):
    """Simulates adding a record to a CRM.

    Args:
        data (dict): A dictionary containing the record data.
    """
    print("--- CRM Placeholder: Adding New Record ---")
    for key, value in data.items():
        print(f"{key}: {value}")
    print("---------------------------------------")

if __name__ == "__main__":
    example_data = {
        "first_name": "John",
        "last_name": "Doe",
        "property_address": "123 Main St",
        "property_city": "Anytown",
        "property_state": "PA",
        "property_zip": "12345",
        "mailing_address": "456 Oak Ave",
        "mailing_city": "Someplace",
        "mailing_state": "PA",
        "mailing_zip": "67890",
        "phone_number": "555-123-4567",
        "attorney_name": "Jane Smith",
        "attorney_phone": "555-987-6543",
        "notes": "Probate lead - Richard Roe"
    }
    add_record_to_crm(example_data)


