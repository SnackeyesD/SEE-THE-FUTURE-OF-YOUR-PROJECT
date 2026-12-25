"""Pièces fixes d'une présentation : thème, masques et assemblage (ADR 0029)."""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass, field

from .ooxml import content_types, package, relationships, xml_text

A = "http://schemas.openxmlformats.org/drawingml/2006/main"
C = "http://schemas.openxmlformats.org/drawingml/2006/chart"
P = "http://schemas.openxmlformats.org/presentationml/2006/main"
R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
NS = f'xmlns:a="{A}" xmlns:r="{R}" xmlns:p="{P}"'
_KIND = "application/vnd.openxmlformats-officedocument."
_SLIDE = f"{_KIND}presentationml."
SHEET_KIND = f"{_KIND}spreadsheetml.sheet"

WIDTH, HEIGHT = 960, 540
"""Diapositive 16:9, en points."""


@dataclass
class Chart:
    xml: str
    workbook: bytes


@dataclass
class Slide:
    shapes: list[str] = field(default_factory=list)
    notes: list[str] = field(default_factory=list)
    charts: list[Chart] = field(default_factory=list)


def emu(points: float) -> int:
    return round(points * 12_700)


def frame(x: float, y: float, w: float, h: float, tag: str = "a") -> str:
    return (
        f'<{tag}:xfrm><a:off x="{emu(x)}" y="{emu(y)}"/>'
        f'<a:ext cx="{emu(w)}" cy="{emu(h)}"/></{tag}:xfrm>'
    )


def tree(shapes: str) -> str:
    return (
        '<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>'
        '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/>'
        f'<a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>{shapes}</p:spTree>'
    )


def write_presentation(slides: Sequence[Slide], language: str) -> bytes:
    overrides = {
        "ppt/presentation.xml": f"{_SLIDE}presentation.main+xml",
        "ppt/slideMasters/slideMaster1.xml": f"{_SLIDE}slideMaster+xml",
        "ppt/slideLayouts/slideLayout1.xml": f"{_SLIDE}slideLayout+xml",
        "ppt/notesMasters/notesMaster1.xml": f"{_SLIDE}notesMaster+xml",
        "ppt/theme/theme1.xml": f"{_KIND}theme+xml",
        "ppt/theme/theme2.xml": f"{_KIND}theme+xml",
    }
    parts: dict[str, str | bytes] = {
        "ppt/slideMasters/slideMaster1.xml": _MASTER,
        "ppt/slideMasters/_rels/slideMaster1.xml.rels": relationships({
            "rId1": ("slideLayout", "../slideLayouts/slideLayout1.xml"),
            "rId2": ("theme", "../theme/theme1.xml"),
        }),
        "ppt/slideLayouts/slideLayout1.xml": _LAYOUT,
        "ppt/slideLayouts/_rels/slideLayout1.xml.rels": relationships({
            "rId1": ("slideMaster", "../slideMasters/slideMaster1.xml"),
        }),
        "ppt/notesMasters/notesMaster1.xml": _NOTES_MASTER,
        "ppt/notesMasters/_rels/notesMaster1.xml.rels": relationships({
            "rId1": ("theme", "../theme/theme2.xml"),
        }),
        "ppt/theme/theme1.xml": _THEME,
        "ppt/theme/theme2.xml": _THEME,
    }
    targets = {
        "rId1": ("slideMaster", "slideMasters/slideMaster1.xml"),
        "rId2": ("notesMaster", "notesMasters/notesMaster1.xml"),
        "rId3": ("theme", "theme/theme1.xml"),
    }
    listed = ""
    charts = 0
    for number, slide in enumerate(slides, 1):
        name = f"ppt/slides/slide{number}.xml"
        notes = f"ppt/notesSlides/notesSlide{number}.xml"
        targets[f"rId{number + 3}"] = ("slide", f"slides/slide{number}.xml")
        listed += f'<p:sldId id="{255 + number}" r:id="rId{number + 3}"/>'
        links = {
            "rId1": ("slideLayout", "../slideLayouts/slideLayout1.xml"),
            "rId2": ("notesSlide", f"../notesSlides/notesSlide{number}.xml"),
        }
        for offset, chart in enumerate(slide.charts, 3):
            charts += 1
            links[f"rId{offset}"] = ("chart", f"../charts/chart{charts}.xml")
            parts[f"ppt/charts/chart{charts}.xml"] = chart.xml
            parts[f"ppt/charts/_rels/chart{charts}.xml.rels"] = relationships({
                "rId1": ("package", f"../embeddings/data{charts}.xlsx"),
            })
            parts[f"ppt/embeddings/data{charts}.xlsx"] = chart.workbook
            overrides[f"ppt/charts/chart{charts}.xml"] = f"{_KIND}drawingml.chart+xml"
            overrides[f"ppt/embeddings/data{charts}.xlsx"] = SHEET_KIND
        overrides[name] = f"{_SLIDE}slide+xml"
        overrides[notes] = f"{_SLIDE}notesSlide+xml"
        parts[name] = (
            f'<p:sld {NS}><p:cSld>{tree("".join(slide.shapes))}</p:cSld>'
            "<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>"
        )
        parts[f"ppt/slides/_rels/slide{number}.xml.rels"] = relationships(links)
        parts[notes] = _notes(slide.notes, language)
        parts[f"ppt/notesSlides/_rels/notesSlide{number}.xml.rels"] = relationships({
            "rId1": ("notesMaster", "../notesMasters/notesMaster1.xml"),
            "rId2": ("slide", f"../slides/slide{number}.xml"),
        })
    presentation = (
        f'<p:presentation {NS} saveSubsetFonts="1">'
        '<p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>'
        '<p:notesMasterIdLst><p:notesMasterId r:id="rId2"/></p:notesMasterIdLst>'
        f"<p:sldIdLst>{listed}</p:sldIdLst>"
        f'<p:sldSz cx="{emu(WIDTH)}" cy="{emu(HEIGHT)}"/>'
        '<p:notesSz cx="6858000" cy="9144000"/></p:presentation>'
    )
    return package({
        "[Content_Types].xml": content_types(overrides),
        "_rels/.rels": relationships({"rId1": ("officeDocument", "ppt/presentation.xml")}),
        "ppt/presentation.xml": presentation,
        "ppt/_rels/presentation.xml.rels": relationships(targets),
        **parts,
    })


def _notes(lines: Sequence[str], language: str) -> str:
    texts = [part for line in lines for part in (line.splitlines() or [""])]
    paragraphs = "".join(
        f'<a:p><a:r><a:rPr lang="{language}"/><a:t>{xml_text(text)}</a:t></a:r></a:p>'
        if text else "<a:p/>"
        for text in texts
    ) or "<a:p/>"
    return (
        f"<p:notes {NS}><p:cSld>" + tree(
            '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide"/><p:cNvSpPr>'
            '<a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr>'
            '<p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp>'
            '<p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes"/><p:cNvSpPr>'
            '<a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr>'
            f"</p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>{paragraphs}</p:txBody></p:sp>"
        ) + "</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>"
    )


def _colour(name: str, value: str) -> str:
    return f'<a:{name}><a:srgbClr val="{value}"/></a:{name}>'


# Charte de l'application (tokens de ``@see/ui``) : fond encre, accent cyan.
_THEME = (
    f'<a:theme xmlns:a="{A}" name="See The Future"><a:themeElements>'
    '<a:clrScheme name="See The Future">'
    + "".join(_colour(name, value) for name, value in (
        ("dk1", "0B0E14"), ("lt1", "E9EDF5"), ("dk2", "161B26"), ("lt2", "9AA3B6"),
        ("accent1", "22D3EE"), ("accent2", "34D399"), ("accent3", "FBBF24"),
        ("accent4", "F87171"), ("accent5", "4F8EF7"), ("accent6", "AB8FF7"),
        ("hlink", "22D3EE"), ("folHlink", "AB8FF7"),
    ))
    + '</a:clrScheme><a:fontScheme name="See The Future">'
    + "".join(
        f'<a:{kind}><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:{kind}>'
        for kind in ("majorFont", "minorFont")
    )
    + '</a:fontScheme><a:fmtScheme name="See The Future"><a:fillStyleLst>'
    + '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>' * 3
    + "</a:fillStyleLst><a:lnStyleLst>"
    + '<a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>' * 3
    + "</a:lnStyleLst><a:effectStyleLst>"
    + "<a:effectStyle><a:effectLst/></a:effectStyle>" * 3
    + "</a:effectStyleLst><a:bgFillStyleLst>"
    + '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>' * 3
    + "</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>"
)

_TITLE = (
    '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr>'
    '<p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr>'
    + frame(48, 28, 864, 50)
    + '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody>'
    '<a:bodyPr lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr"/><a:lstStyle/>'
    "<a:p><a:endParaRPr/></a:p></p:txBody></p:sp>"
)


def _levels(size: int, colour: str) -> str:
    return "".join(
        f'<a:lvl{level}pPr algn="l"><a:buNone/><a:defRPr sz="{size}"><a:solidFill>'
        f'<a:schemeClr val="{colour}"/></a:solidFill><a:latin typeface="+mn-lt"/></a:defRPr>'
        f"</a:lvl{level}pPr>"
        for level in range(1, 10)
    )


_MASTER = (
    f'<p:sldMaster {NS}><p:cSld><p:bg><p:bgPr><a:solidFill><a:schemeClr val="bg1"/></a:solidFill>'
    f"<a:effectLst/></p:bgPr></p:bg>{tree(_TITLE)}</p:cSld>"
    '<p:clrMap bg1="dk1" tx1="lt1" bg2="dk2" tx2="lt2" accent1="accent1" accent2="accent2" '
    'accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" '
    'folHlink="folHlink"/>'
    '<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>'
    '<p:txStyles><p:titleStyle><a:lvl1pPr algn="l"><a:buNone/><a:defRPr sz="2800" b="1">'
    '<a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mj-lt"/></a:defRPr>'
    f"</a:lvl1pPr></p:titleStyle><p:bodyStyle>{_levels(1800, 'tx1')}</p:bodyStyle>"
    f"<p:otherStyle>{_levels(1800, 'tx1')}</p:otherStyle></p:txStyles></p:sldMaster>"
)
_LAYOUT = (
    f'<p:sldLayout {NS} type="titleOnly" preserve="1"><p:cSld name="Title">{tree(_TITLE)}'
    "</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>"
)
_NOTES_MASTER = (
    f'<p:notesMaster {NS}><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/>'
    "</a:solidFill><a:effectLst/></p:bgPr></p:bg>" + tree(
        '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide"/><p:cNvSpPr>'
        '<a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr>'
        '<p:nvPr><p:ph type="sldImg" idx="2"/></p:nvPr></p:nvSpPr><p:spPr>'
        + frame(54, 54, 432, 243)
        + '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:sp>'
        '<p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes"/><p:cNvSpPr><a:spLocks noGrp="1"/>'
        '</p:cNvSpPr><p:nvPr><p:ph type="body" sz="quarter" idx="1"/></p:nvPr></p:nvSpPr><p:spPr>'
        + frame(54, 320, 432, 360)
        + '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>'
        "<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr/></a:p></p:txBody></p:sp>"
    )
    + '</p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" '
    'accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" '
    f'hlink="hlink" folHlink="folHlink"/><p:notesStyle>{_levels(1200, "tx1")}</p:notesStyle>'
    "</p:notesMaster>"
)
