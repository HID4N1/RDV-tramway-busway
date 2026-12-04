from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ("user", "0008_customuser_locations"),
    ]

    operations = [
        migrations.AlterField(
            model_name="authemaildelivery",
            name="kind",
            field=models.CharField(
                choices=[
                    ("verify", "Verification"),
                    ("reset", "Password reset"),
                    ("password_change", "Password change verification"),
                ],
                max_length=16,
            ),
        ),
        migrations.CreateModel(
            name="PasswordChangeChallenge",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("code_hash", models.CharField(max_length=128)),
                ("expires_at", models.DateTimeField()),
                ("attempts", models.PositiveSmallIntegerField(default=0)),
                ("sent_at", models.DateTimeField()),
                ("user", models.OneToOneField(
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name="password_change_challenge",
                    to=settings.AUTH_USER_MODEL,
                )),
            ],
        ),
    ]
