from __future__ import annotations

import logging
from collections.abc import Callable
from typing import TypeVar

from see_storage import ProjectStore, default_data_dir

from .main_thread import MainThreadCalls, OwnerThreadProxy

logger = logging.getLogger(__name__)

T = TypeVar("T")

_store: ProjectStore | None = None
_owner_calls: MainThreadCalls | None = None


def bind_owner_thread(calls: MainThreadCalls | None) -> None:
    """Déclare le thread propriétaire de la connexion SQLite.

    Hors de ce thread, ``get_store`` renvoie un proxy dont chaque appel est
    exécuté par le propriétaire.
    """

    global _owner_calls
    _owner_calls = calls


def _owned_store() -> ProjectStore:
    global _store
    if _store is None:
        _store = ProjectStore(default_data_dir())
        try:
            removed = _store.prune_all()
        except Exception as error:  # pragma: no cover - défense au démarrage
            logger.warning("purge des runs impossible: %s", error)
        else:
            if removed:
                logger.info("purge des runs: %s supprimé(s)", removed)
    return _store


def get_store() -> ProjectStore:
    calls = _owner_calls
    if calls is not None and not calls.on_owner_thread():
        store = calls.call(_owned_store)
        return OwnerThreadProxy(store, calls)  # type: ignore[return-value]
    return _owned_store()


def with_store(function: Callable[[ProjectStore], T]) -> T:
    """Exécute ``function`` sur le thread propriétaire, en un seul passage."""

    calls = _owner_calls
    if calls is not None and not calls.on_owner_thread():
        return calls.call(lambda: function(_owned_store()))
    return function(_owned_store())


def close_store() -> None:
    global _store
    if _store is not None:
        _store.close()
        _store = None
