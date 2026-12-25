"""Brühbuch: gemeinsame Kaffeedaten für mehrere Handys."""

from __future__ import annotations

import hmac
from http import HTTPStatus

from aiohttp import web

from homeassistant.components.http import KEY_HASS, HomeAssistantView
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant

from .const import CONF_KEY, DATABASE, DOMAIN
from .store import InvalidRequest, Store


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Speicher öffnen und die Adresse für die App freischalten."""
    store = await hass.async_add_executor_job(Store, hass.config.path(DATABASE))
    first_setup = DOMAIN not in hass.data
    hass.data[DOMAIN] = {"store": store, "key": entry.data[CONF_KEY]}
    # Adressen lassen sich in Home Assistant nicht wieder abmelden, deshalb nur einmal anlegen.
    if first_setup:
        hass.http.register_view(SyncView())
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Zugang sperren. Die Daten bleiben in der Datei erhalten."""
    hass.data[DOMAIN] = {}
    return True


class SyncView(HomeAssistantView):
    """Hier gleicht die App ihre Daten ab."""

    url = "/api/bruehbuch/sync"
    name = "api:bruehbuch:sync"
    # Eigener Schlüssel statt Home-Assistant-Anmeldung: Er öffnet nur die Kaffeedaten.
    requires_auth = False
    # Die App liegt auf einer anderen Adresse. Ohne den Schlüssel bringt der Zugriff nichts.
    cors_allowed = True

    async def post(self, request: web.Request) -> web.Response:
        """Änderungen annehmen und neue zurückgeben."""
        hass = request.app[KEY_HASS]
        data = hass.data.get(DOMAIN)
        if not data:
            return self.json_message("Brühbuch ist nicht eingerichtet", HTTPStatus.SERVICE_UNAVAILABLE)

        expected = f"Bearer {data['key']}".encode()
        if not hmac.compare_digest(request.headers.get("Authorization", "").encode(), expected):
            return self.json_message("Falscher Schlüssel", HTTPStatus.UNAUTHORIZED)

        try:
            body = await request.json()
        except ValueError:
            return self.json_message("Kein gültiges JSON", HTTPStatus.BAD_REQUEST)
        try:
            return self.json(await hass.async_add_executor_job(data["store"].sync, body))
        except InvalidRequest as error:
            return self.json_message(str(error), HTTPStatus.BAD_REQUEST)
