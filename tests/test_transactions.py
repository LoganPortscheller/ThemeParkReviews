import unittest

from app import Park, app, db, transactional


class TransactionTests(unittest.TestCase):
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

    def test_database_uses_serializable_isolation(self):
        with app.app_context(), db.engine.connect() as connection:
            self.assertEqual(connection.get_isolation_level(), "SERIALIZABLE")

    def test_api_write_is_committed_when_request_completes(self):
        response = self.client.post(
            "/api/parks",
            json={"name": "Example Park", "address": "Example City"},
        )

        self.assertEqual(response.status_code, 201)
        self.assertIsInstance(response.json["park_id"], int)
        with app.app_context():
            self.assertEqual(Park.query.count(), 1)

    def test_transaction_rolls_back_if_operation_raises(self):
        @transactional
        def failing_operation():
            db.session.add(Park(name="Uncommitted Park", address="Nowhere"))
            raise RuntimeError("Simulated failure")

        with app.app_context():
            with self.assertRaisesRegex(RuntimeError, "Simulated failure"):
                failing_operation()

            self.assertEqual(Park.query.count(), 0)


if __name__ == "__main__":
    unittest.main()
