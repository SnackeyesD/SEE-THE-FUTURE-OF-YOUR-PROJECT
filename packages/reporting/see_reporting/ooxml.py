"""Archive Office Open XML déterministe, sans dépendance (ADR 0029).

Un fichier Office est une archive ZIP de documents XML. Dates fixes, ordre fixe
et aucune métadonnée personnelle : le même contenu donne les mêmes octets.
"""

from __future__ import annotations

import io
import re
import zipfile
from collections.abc import Mapping
from xml.sax.saxutils import escape

XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
_EPOCH = (1980, 1, 1, 0, 0, 0)
_FORBIDDEN = re.compile("[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff\ufffe\uffff]")


def package(parts: Mapping[str, str | bytes]) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        for name, content in parts.items():
            info = zipfile.ZipInfo(name, _EPOCH)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.create_system = 0
            data = content if isinstance(content, bytes) else (XML_HEAD + content).encode("utf-8")
            archive.writestr(info, data)
    return buffer.getvalue()


def xml_text(value: str) -> str:
    """Texte sûr dans un élément ou un attribut ; les caractères interdits sont retirés."""

    return escape(_FORBIDDEN.sub("", value), {'"': "&quot;"})


def relationships(targets: Mapping[str, tuple[str, str]]) -> str:
    """``{identifiant: (type, cible)}`` vers un fichier ``.rels``."""

    base = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/"
    items = "".join(
        f'<Relationship Id="{key}" Type="{base}{kind}" Target="{target}"/>'
        for key, (kind, target) in targets.items()
    )
    return (
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        f"{items}</Relationships>"
    )


def content_types(overrides: Mapping[str, str]) -> str:
    items = "".join(
        f'<Override PartName="/{name}" ContentType="{kind}"/>' for name, kind in overrides.items()
    )
    return (
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        '<Default Extension="rels" '
        'ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        '<Default Extension="xml" ContentType="application/xml"/>'
        f"{items}</Types>"
    )
