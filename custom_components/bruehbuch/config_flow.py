"""Einrichtung über die Oberfläche von Home Assistant."""

from __future__ import annotations

import secrets
from typing import Any

import voluptuous as vol

from homeassistant.config_entries import ConfigEntry, ConfigFlow, ConfigFlowResult, OptionsFlow
from homeassistant.core import callback

from .const import CONF_KEY, DOMAIN


class BruehbuchConfigFlow(ConfigFlow, domain=DOMAIN):
    """Erzeugt beim Hinzufügen einen Schlüssel für die App."""

    VERSION = 1
    _key: str | None = None

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Schlüssel anzeigen und speichern."""
        self._key = self._key or secrets.token_urlsafe(24)
        if user_input is not None:
            return self.async_create_entry(title="Brühbuch", data={CONF_KEY: self._key})
        return self.async_show_form(step_id="user", description_placeholders={"key": self._key})

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlow:
        """Über „Konfigurieren" lässt sich der Schlüssel später wieder ansehen."""
        return BruehbuchOptionsFlow()


class BruehbuchOptionsFlow(OptionsFlow):
    """Zeigt den Schlüssel und kann ihn erneuern."""

    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Schlüssel anzeigen, auf Wunsch einen neuen erzeugen."""
        if user_input is None:
            return self.async_show_form(
                step_id="init",
                data_schema=vol.Schema({vol.Optional("renew", default=False): bool}),
                description_placeholders={"key": self.config_entry.data[CONF_KEY]},
            )
        if user_input.get("renew"):
            key = secrets.token_urlsafe(24)
            self.hass.config_entries.async_update_entry(self.config_entry, data={CONF_KEY: key})
            self.hass.config_entries.async_schedule_reload(self.config_entry.entry_id)
            return self.async_show_form(
                step_id="done", data_schema=vol.Schema({}), description_placeholders={"key": key}
            )
        return self.async_create_entry(data={})

    async def async_step_done(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Neuer Schlüssel wurde gezeigt."""
        return self.async_create_entry(data={})
