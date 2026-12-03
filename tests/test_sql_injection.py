import unittest

from app import app, db


class SqlInjectionProtectionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        app.config.update(
            SQLALCHEMY_DATABASE_URI="sqlite://",
            TESTING=True,
        )
        cls.client = app.test_client()

    def setUp(self):
        with app.app_context():
            db.drop_all()
            db.create_all()

    def tearDown(self):
        with app.app_context():
            db.session.remove()

    def test_sql_looking_text_is_stored_as_data(self):
        payload = "'; DROP TABLE user; --"

        response = self.client.post(
            "/api/parks",
            json={"name": payload, "address": "Example address"},
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json["name"], payload)

        user_response = self.client.post(
            "/api/users",
            json={"username": payload},
        )
        self.assertEqual(user_response.status_code, 201)
        self.assertEqual(user_response.json["username"], payload)

        users_response = self.client.get("/api/users")
        self.assertEqual(users_response.status_code, 200)
        self.assertEqual(
            [user["username"] for user in users_response.json],
            [payload],
        )

    def test_rejects_non_string_and_oversized_text_fields(self):
        non_string = self.client.post(
            "/api/parks",
            json={"name": {"$ne": ""}, "address": "Example address"},
        )
        oversized = self.client.post(
            "/api/users",
            json={"username": "u" * 81},
        )

        self.assertEqual(non_string.status_code, 400)
        self.assertEqual(oversized.status_code, 400)


if __name__ == "__main__":
    unittest.main()
