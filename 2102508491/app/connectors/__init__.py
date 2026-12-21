from app.connectors.base import BaseConnector
from app.connectors.telegram import TelegramConnector

CONNECTORS = {
    "telegram": TelegramConnector(),
}

def get_connector(connector_type: str) -> BaseConnector:
    return CONNECTORS.get(connector_type, CONNECTORS["telegram"])

__all__ = [
    "BaseConnector",
    "TelegramConnector",
    "CONNECTORS",
    "get_connector"
]
