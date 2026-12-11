import unittest

from sqlalchemy import inspect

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

    def test_init_db_adds_indexes_to_existing_tables(self):
        index_names = {
            index.name
            for table in db.metadata.tables.values()
            for index in table.indexes
        }
        with app.app_context(), db.engine.begin() as connection:
            for index_name in index_names:
                connection.exec_driver_sql(f'DROP INDEX IF EXISTS "{index_name}"')

        result = app.test_cli_runner().invoke(args=["init-db"])
        self.assertEqual(result.exit_code, 0, result.output)

        with app.app_context():
            inspector = inspect(db.engine)
            actual_indexes = {
                index["name"]
                for table_name in db.metadata.tables
                for index in inspector.get_indexes(table_name)
            }
            self.assertTrue(index_names.issubset(actual_indexes))


if __name__ == "__main__":
    unittest.main()
