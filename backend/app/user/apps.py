from django.apps import AppConfig


class UserConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "app.user"

    def ready(self):
        from django.db.models.signals import post_migrate
        post_migrate.connect(configure_account_admins, sender=self)


def configure_account_admins(sender, using, **kwargs):
    from django.db import connections
    from django.contrib.auth.models import Group, Permission
    from django.contrib.contenttypes.models import ContentType
    from .models import Agent, Client, CustomUser

    group, _ = Group.objects.using(using).get_or_create(name="RDV Account Administrators")
    permissions = []
    for model in (CustomUser, Agent, Client):
        content_type = ContentType.objects.db_manager(using).get_for_model(model, for_concrete_model=False)
        for action in ("view", "add", "change"):
            permissions.append(Permission.objects.using(using).get(
                content_type=content_type, codename=f"{action}_{model._meta.model_name}"))
    group.permissions.set(permissions)
    with connections[using].cursor() as cursor:
        cursor.execute(f'SELECT * FROM "{CustomUser._meta.db_table}" LIMIT 0')
        columns = {column[0] for column in cursor.description}
    if "reset_delivery_id" not in columns:
        return
    for user in CustomUser.objects.using(using).filter(role=CustomUser.Role.ADMIN, is_superuser=False):
        if not user.is_staff:
            CustomUser.objects.using(using).filter(pk=user.pk).update(is_staff=True)
        user.groups.add(group)
