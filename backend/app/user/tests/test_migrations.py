from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TransactionTestCase
from django.utils import timezone


class CategoryMigrationTests(TransactionTestCase):
    migrate_from = [("user", "0001_initial")]
    migrate_to = [("user", "0002_client_profile")]

    def setUp(self):
        executor = MigrationExecutor(connection)
        executor.migrate(self.migrate_from)
        self.old_user = executor.loader.project_state(self.migrate_from).apps.get_model("user", "CustomUser")
        self.addCleanup(self.restore_schema)

    def restore_schema(self):
        # Invalid fixtures must be repaired before restoring the latest schema.
        with connection.cursor() as cursor:
            cursor.execute("UPDATE user_customuser SET category = 'student' WHERE category = 'unexpected'")
        executor = MigrationExecutor(connection)
        executor.migrate(self.migrate_to)
        model = executor.loader.project_state(self.migrate_to).apps.get_model("user", "CustomUser")
        model.objects.filter(is_staff=True, is_superuser=False, category__isnull=True).update(category=1)
        executor = MigrationExecutor(connection)
        executor.migrate(executor.loader.graph.leaf_nodes())

    def create_old_user(self, category, index, **extra):
        return self.old_user.objects.create(
            email=f"old{index}@example.com", phone=f"+21261234560{index}",
            first_name="Existing", last_name="Client", category=category,
            password="pbkdf2_sha256$existing$hash", email_verified=True,
            verification_code_hash="existing-code-hash", verification_attempts=2,
            verification_expires_at=timezone.now(), **extra,
        )

    def test_existing_accounts_are_preserved(self):
        original = [
            self.create_old_user("student", 0), self.create_old_user("employee", 1),
            self.create_old_user("", 2, is_staff=True),
            self.create_old_user("", 3, is_superuser=True),
        ]
        executor = MigrationExecutor(connection)
        executor.migrate(self.migrate_to)
        user_model = executor.loader.project_state(self.migrate_to).apps.get_model("user", "CustomUser")
        for old, category in zip(original, (1, 2, None, None)):
            user = user_model.objects.get(pk=old.pk)
            self.assertEqual(user.category, category)
            for field in ("email", "phone", "first_name", "last_name", "password", "email_verified",
                          "verification_code_hash", "verification_attempts", "verification_expires_at",
                          "is_staff", "is_superuser", "date_joined"):
                self.assertEqual(getattr(user, field), getattr(old, field))
            self.assertIsNone(user.subscription_card_serial_number)

    def test_unexpected_category_aborts_without_changes(self):
        student = self.create_old_user("student", 0)
        invalid = self.create_old_user("unexpected", 1)
        with self.assertRaisesRegex(RuntimeError, "Unexpected user categories.*unexpected"):
            MigrationExecutor(connection).migrate(self.migrate_to)
        self.assertEqual(self.old_user.objects.get(pk=student.pk).category, "student")
        self.assertEqual(self.old_user.objects.get(pk=invalid.pk).category, "unexpected")
        self.old_user.objects.filter(pk=invalid.pk).update(category="employee")

    def test_empty_client_category_aborts(self):
        user = self.create_old_user("", 0)
        with self.assertRaisesRegex(RuntimeError, "Unexpected user categories"):
            MigrationExecutor(connection).migrate(self.migrate_to)
        self.assertEqual(self.old_user.objects.get(pk=user.pk).category, "")
        self.old_user.objects.filter(pk=user.pk).update(category="student")



class RoleMigrationTests(TransactionTestCase):
    old = [("user", "0002_client_profile")]
    new = [("user", "0003_remove_customuser_user_valid_category_and_more")]

    def setUp(self):
        executor = MigrationExecutor(connection)
        executor.migrate(self.old)
        self.old_user = executor.loader.project_state(self.old).apps.get_model("user", "CustomUser")
        self.addCleanup(self.restore_schema)

    def restore_schema(self):
        executor = MigrationExecutor(connection)
        executor.migrate(executor.loader.graph.leaf_nodes())

    def create_old_user(self, index, **extra):
        return self.old_user.objects.create(
            email=f"legacy{index}@example.com", phone=f"+21261234560{index}",
            first_name="Legacy", last_name="Account", password="pbkdf2_sha256$legacy$hash",
            email_verified=True, **extra,
        )

    def test_backfill_preserves_accounts_and_privileges(self):
        client = self.create_old_user(0, category=1)
        admin_user = self.create_old_user(1, category=None, is_staff=True, is_superuser=True)
        MigrationExecutor(connection).migrate(self.new)
        model = MigrationExecutor(connection).loader.project_state(self.new).apps.get_model("user", "CustomUser")
        for old, role in ((client, 1), (admin_user, 2)):
            user = model.objects.get(pk=old.pk)
            self.assertEqual(user.role, role)
            for field in ("email", "phone", "password", "email_verified", "is_staff", "is_superuser", "category"):
                self.assertEqual(getattr(user, field), getattr(old, field))

    def test_staff_without_category_aborts_with_id(self):
        user = self.create_old_user(0, category=None, is_staff=True)
        with self.assertRaisesRegex(RuntimeError, f"IDs \\[{user.pk}\\]"):
            MigrationExecutor(connection).migrate(self.new)
        self.assertEqual(self.old_user.objects.get(pk=user.pk).password, user.password)
        self.old_user.objects.filter(pk=user.pk).update(category=1)
