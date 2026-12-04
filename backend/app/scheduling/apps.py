from django.apps import AppConfig


class SchedulingConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "app.scheduling"

    def ready(self):
        from django.db.models.signals import post_migrate
        post_migrate.connect(configure_scheduling_admins, sender=self)


def configure_scheduling_admins(sender, using, **kwargs):
    from django.contrib.auth.models import Group, Permission
    from django.contrib.contenttypes.models import ContentType
    from .models import BookingSettings, Schedule, ScheduleException

    BookingSettings.objects.using(using).get_or_create(pk=1)

    group, _ = Group.objects.using(using).get_or_create(name="RDV Account Administrators")
    permissions = []
    for model in (BookingSettings, Schedule, ScheduleException):
        content_type = ContentType.objects.db_manager(using).get_for_model(model)
        for action in ("view", "add", "change", "delete"):
            if action == "delete" and model is not ScheduleException:
                continue
            if action == "add" and model is BookingSettings:
                continue
            permissions.append(Permission.objects.using(using).get(content_type=content_type, codename=f"{action}_{model._meta.model_name}"))
    group.permissions.add(*permissions)
