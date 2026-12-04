from django.apps import AppConfig


class PlacesConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "app.places"

    def ready(self):
        from django.db.models.signals import post_migrate
        post_migrate.connect(configure_places_admins, sender=self)


def configure_places_admins(sender, using, **kwargs):
    from django.contrib.auth.models import Group, Permission
    from django.contrib.contenttypes.models import ContentType
    from .models import Location, MeetingPoint

    group, _ = Group.objects.using(using).get_or_create(name="RDV Account Administrators")
    for model in (Location, MeetingPoint):
        content_type = ContentType.objects.db_manager(using).get_for_model(model)
        for action in ("view", "add", "change"):
            permission = Permission.objects.using(using).get(
                content_type=content_type, codename=f"{action}_{model._meta.model_name}")
            group.permissions.add(permission)
