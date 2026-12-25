"""Graphiques natifs : valeurs brutes du moteur, modifiables dans PowerPoint."""

from __future__ import annotations

from collections.abc import Sequence

from .ooxml import xml_text
from .pptx_parts import A, C, Chart, R
from .xlsx import Number, Sheet, write_workbook

Series = tuple[str, Sequence[float | None], str]
"""Nom, valeurs et couleur du thème."""

_MONEY = "#,##0"
_PERCENT = "0%"


def line_chart(
    categories: Sequence[str], series: Sequence[Series], x_title: str, y_title: str
) -> Chart:
    plotted = "".join(
        _series(index, item, categories, _MONEY,
                f'<c:spPr><a:ln w="31750" cap="rnd">{_fill(item[2])}<a:round/></a:ln></c:spPr>'
                '<c:marker><c:symbol val="none"/></c:marker>', '<c:smooth val="0"/>')
        for index, item in enumerate(series)
    )
    skip = max(1, round(len(categories) / 12))
    plot = (
        '<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>'
        f'{plotted}<c:marker val="1"/>{_AXES}</c:lineChart>'
        + _category_axis("b", x_title, f'<c:tickLblSkip val="{skip}"/>')
        + _value_axis("l", y_title)
    )
    legend = '<c:legend><c:legendPos val="t"/><c:overlay val="0"/></c:legend>'
    return _chart(plot, legend, categories, series, "money")


def bar_chart(categories: Sequence[str], series: Series) -> Chart:
    labels = (
        f'<c:dLbls><c:numFmt formatCode="{_PERCENT}" sourceLinked="0"/><c:spPr><a:noFill/></c:spPr>'
        '<c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/>'
        '<c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>'
    )
    plotted = _series(0, series, categories, _PERCENT,
                      f'<c:spPr>{_fill(series[2])}</c:spPr><c:invertIfNegative val="0"/>{labels}')
    plot = (
        '<c:barChart><c:barDir val="bar"/><c:grouping val="clustered"/><c:varyColors val="0"/>'
        f'{plotted}<c:gapWidth val="60"/>{_AXES}</c:barChart>'
        + _category_axis("l", "", "", reverse=True)
        + _value_axis("t", "", hidden=True)
    )
    return _chart(plot, "", categories, [series], "percent")


_AXES = '<c:axId val="1001"/><c:axId val="1002"/>'
_GRID = (
    '<c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="2F3849"/></a:solidFill></a:ln></c:spPr>'
)
_TICKS = '<c:majorTickMark val="none"/><c:minorTickMark val="none"/>'


def _fill(colour: str) -> str:
    return f'<a:solidFill><a:schemeClr val="{colour}"/></a:solidFill>'


def _axis_title(text: str) -> str:
    if not text:
        return ""
    return (
        "<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr/></a:pPr><a:r>"
        f'<a:rPr sz="1200" b="0">{_fill("tx2")}</a:rPr><a:t>{xml_text(text)}</a:t></a:r></a:p>'
        '</c:rich></c:tx><c:overlay val="0"/></c:title>'
    )


def _category_axis(place: str, title: str, extra: str, *, reverse: bool = False) -> str:
    order = "maxMin" if reverse else "minMax"
    return (
        f'<c:catAx><c:axId val="1001"/><c:scaling><c:orientation val="{order}"/></c:scaling>'
        f'<c:delete val="0"/><c:axPos val="{place}"/>{_axis_title(title)}'
        f'<c:numFmt formatCode="General" sourceLinked="0"/>{_TICKS}<c:tickLblPos val="low"/>{_GRID}'
        '<c:crossAx val="1002"/><c:crosses val="autoZero"/><c:auto val="0"/>'
        f'<c:lblAlgn val="ctr"/><c:lblOffset val="100"/>{extra}<c:noMultiLvlLbl val="1"/></c:catAx>'
    )


def _value_axis(place: str, title: str, *, hidden: bool = False) -> str:
    grid = "" if hidden else f"<c:majorGridlines>{_GRID}</c:majorGridlines>"
    return (
        '<c:valAx><c:axId val="1002"/><c:scaling><c:orientation val="minMax"/></c:scaling>'
        f'<c:delete val="{int(hidden)}"/><c:axPos val="{place}"/>{grid}{_axis_title(title)}'
        f'<c:numFmt formatCode="{_MONEY}" sourceLinked="0"/>{_TICKS}<c:tickLblPos val="nextTo"/>'
        '<c:spPr><a:ln><a:noFill/></a:ln></c:spPr><c:crossAx val="1001"/>'
        '<c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>'
    )


def _series(index: int, item: Series, categories: Sequence[str], number: str,
            style: str, tail: str = "") -> str:
    name, values, _ = item
    column, last = chr(66 + index), len(categories) + 1
    texts = "".join(
        f'<c:pt idx="{i}"><c:v>{xml_text(text)}</c:v></c:pt>' for i, text in enumerate(categories)
    )
    points = "".join(
        f'<c:pt idx="{i}"><c:v>{value!r}</c:v></c:pt>'
        for i, value in enumerate(values) if value is not None
    )
    count = f'<c:ptCount val="{len(categories)}"/>'
    return (
        f'<c:ser><c:idx val="{index}"/><c:order val="{index}"/><c:tx><c:strRef>'
        f'<c:f>Data!${column}$1</c:f><c:strCache><c:ptCount val="1"/><c:pt idx="0">'
        f"<c:v>{xml_text(name)}</c:v></c:pt></c:strCache></c:strRef></c:tx>{style}"
        f"<c:cat><c:strRef><c:f>Data!$A$2:$A${last}</c:f><c:strCache>{count}{texts}"
        f"</c:strCache></c:strRef></c:cat><c:val><c:numRef><c:f>Data!${column}$2:${column}${last}"
        f"</c:f><c:numCache><c:formatCode>{number}</c:formatCode>{count}{points}"
        f"</c:numCache></c:numRef></c:val>{tail}</c:ser>"
    )


def _chart(plot: str, legend: str, categories: Sequence[str], series: Sequence[Series],
           style: str) -> Chart:
    sheet = Sheet("Data", (44, *(20 for _ in series)))
    sheet.header("", *(name for name, _, _ in series))
    for index, category in enumerate(categories):
        sheet.add(category, *(Number(values[index], style) for _, values, _ in series))
    return Chart(
        f'<c:chartSpace xmlns:c="{C}" xmlns:a="{A}" xmlns:r="{R}"><c:roundedCorners val="0"/>'
        f'<c:chart><c:autoTitleDeleted val="1"/><c:plotArea><c:layout/>{plot}</c:plotArea>{legend}'
        '<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart>'
        "<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>"
        f'<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1200">{_fill("tx1")}'
        '<a:latin typeface="+mn-lt"/></a:defRPr></a:pPr><a:endParaRPr/></a:p></c:txPr>'
        '<c:externalData r:id="rId1"><c:autoUpdate val="0"/></c:externalData></c:chartSpace>',
        write_workbook([sheet]),
    )


