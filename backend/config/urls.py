from django.contrib import admin
from django.urls import include, path

urlpatterns = [
    path("admin/", admin.site.urls),
    # api's 
    path("api/v1/auth/", include("app.user.urls")),
    path("api/v1/", include("app.places.urls")),
    path("api/v1/", include("app.scheduling.urls")),
    path("api/v1/", include("app.reservations.urls")),
]
