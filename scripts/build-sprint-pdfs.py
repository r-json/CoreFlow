#!/usr/bin/env python3
"""
Build publication-grade LaTeX PDFs for every CoreFlow sprint directory (docs/sprint-*).

Generates, for each sprint-N directory:
  1. docs/sprint-N/CoreFlow-Sprint-N-Closure-Pack.pdf  (complete bound dossier)
  2. docs/sprint-N/pdf/<doc>.pdf                       (6 standalone PDFs, 1 per .md)
  3. docs/sprint-N/latex/CoreFlow-Sprint-N-Closure-Pack.tex (clean XeLaTeX source)

Usage:
  python3 scripts/build-sprint-pdfs.py
  python3 scripts/build-sprint-pdfs.py --sprint sprint-1
"""

from __future__ import annotations

import argparse
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
DOCS_DIR = REPO_ROOT / "docs"
LATEX_STYLE_DIR = DOCS_DIR / "latex"

DOC_ORDER_PATTERNS = [
    ("release-notes", "Release Notes"),
    ("user-story-report", "User Story Report"),
    ("test-case-report", "Test Case Report"),
    ("planned-vs-actual", "Planned vs. Actual Report"),
    ("sprint-sign-off", "Sprint Sign-Off Document"),
    ("retrospective", "Sprint Retrospective"),
]

STANDALONE_LANDSCAPE_STEMS = {"user-story-report", "planned-vs-actual"}


def escape_latex_text(text: str) -> str:
    """Escape LaTeX special characters in plain prose (outside math/code/commands)."""
    replacements = [
        ("\\", r"\textbackslash{}"),
        ("{", r"\{"),
        ("}", r"\}"),
        ("#", r"\#"),
        ("$", r"\$"),
        ("%", r"\%"),
        ("&", r"\&"),
        ("_", r"\_"),
        ("^", r"\textasciicircum{}"),
        ("~", r"\textasciitilde{}"),
    ]
    for old, new in replacements:
        text = text.replace(old, new)

    # Normalize Unicode math / typography symbols cleanly for XeLaTeX
    unicode_map = {
        "⚠️": r"\textbf{[!]}",
        "⚠": r"\textbf{[!]}",
        "×": r"$\times$",
        "≥": r"$\ge$",
        "≤": r"$\le$",
        "±": r"$\pm$",
        "→": r"$\rightarrow$",
        "−": r"$-$",
        "·": r"\textperiodcentered{}",
        "—": r"\textemdash{}",
        "–": r"\textendash{}",
        "“": "``",
        "”": "''",
        "’": "'",
        "‘": "`",
    }
    for old, new in unicode_map.items():
        text = text.replace(old, new)
    return text


def escape_latex_code(code: str, allow_breaks: bool = True) -> str:
    """Escape text for monospace inline code with safe break points."""
    out: list[str] = []
    run_len = 0
    length = len(code)
    for idx, ch in enumerate(code):
        if ch == "\\":
            out.append(r"\textbackslash{}")
        elif ch == "{":
            out.append(r"\{")
        elif ch == "}":
            out.append(r"\}")
        elif ch == "#":
            out.append(r"\#")
        elif ch == "$":
            out.append(r"\$")
        elif ch == "%":
            out.append(r"\%")
        elif ch == "&":
            out.append(r"\&")
        elif ch == "_":
            out.append(r"\_")
        elif ch == "^":
            out.append(r"\textasciicircum{}")
        elif ch == "~":
            out.append(r"\textasciitilde{}")
        elif ch == "⚠️" or ch == "⚠":
            out.append("[!]")
        elif ch == "−":
            out.append("-")
        elif ch == "×":
            out.append("x")
        elif ch == "≥":
            out.append(">=")
        elif ch == "→":
            out.append("->")
        elif ch == "–":
            out.append("-")
        elif ch == "—":
            out.append("--")
        elif ch == "·":
            out.append(".")
        else:
            out.append(ch)

        if allow_breaks:
            prev_ch = code[idx - 1] if idx > 0 else " "
            next_ch = code[idx + 1] if idx + 1 < length else " "
            # Never split a CLI flag prefix like `--json` or `-D` or leading `_gitignore`
            is_flag_dash = ch == "-" and (prev_ch in " (-" or next_ch == "-")
            is_leading_dot_or_us = ch in "._" and prev_ch in " (/"
            if ch in "/_-.:@=,;" and not is_flag_dash and not is_leading_dot_or_us:
                out.append(r"\allowbreak{}")
                run_len = 0
            elif ch == " ":
                run_len = 0
            else:
                run_len += 1
                if run_len >= 22:
                    out.append(r"\allowbreak{}")
                    run_len = 0
    return "".join(out)


def escape_url(url: str) -> str:
    """Escape characters that break \\href first argument inside tables."""
    return url.replace("\\", "%5C").replace("#", r"\#").replace("%", r"\%")


def shorten_bare_url(url: str) -> str:
    """Create a readable, breakable display label for a bare https:// URL."""
    label = re.sub(r"^https?://(www\.)?", "", url)
    label = label.replace("github.com/r-json/CoreFlow/actions/runs/", "GH Actions Run ")
    label = label.replace("github.com/r-json/CoreFlow/pull/", "github.com/.../pull/")
    label = label.replace("/job/", " / Job ")
    return label


# Set by --signature. The image is the signer's own and stays out of the repository.
SIGNATURE: Path | None = None


def signature_latex() -> str:
    if SIGNATURE is None:
        return r"\cfsigline{}"
    return rf"\includegraphics[width=3.2cm]{{{SIGNATURE}}}"


def format_inline(text: str, *, internal_links: dict[str, str] | None = None) -> str:
    """Convert Markdown inline syntax (code, links, bold, italic, checkboxes) to LaTeX."""
    tokens: list[str] = []

    def stash(latex: str) -> str:
        idx = len(tokens)
        tokens.append(latex)
        return f"\x00TOK{idx}\x00"

    # 1. Special signature/checkbox markers in sign-off tables
    text = text.replace("`_______________`", stash(signature_latex()))
    text = text.replace("`__________`", stash(r"\cfdateline{}"))
    text = text.replace("`[ ] Approved`", stash(r"\cfcheckbox{} Approved"))
    text = text.replace("`[ ] Conditional`", stash(r"\cfcheckbox{} Conditional"))
    text = text.replace("`[ ] Revisions`", stash(r"\cfcheckbox{} Revisions"))
    text = text.replace("`[ ] Reviewed`", stash(r"\cfcheckbox{} Reviewed"))
    text = text.replace("`[ ] Feedback Given`", stash(r"\cfcheckbox{} Feedback Given"))

    # 2. Markdown links: [label](target) — handle nested backticks inside label
    link_re = re.compile(r"\[([^\]]+)\]\(([^)]+)\)")

    def repl_link(m: re.Match[str]) -> str:
        raw_label, target = m.group(1), m.group(2).strip()
        rendered_label = format_inline(raw_label, internal_links=internal_links)
        if target.startswith(("http://", "https://")):
            return stash(rf"\href{{{escape_url(target)}}}{{{rendered_label}}}")
        # Relative .md link inside same sprint closure pack
        if internal_links and target in internal_links:
            anchor = internal_links[target]
            return stash(rf"\hyperlink{{{anchor}}}{{{rendered_label}}}")
        return stash(rendered_label)

    text = link_re.sub(repl_link, text)

    # 3. Inline code spans `...`
    code_re = re.compile(r"`([^`]+)`")

    def repl_code(m: re.Match[str]) -> str:
        inner = m.group(1)
        return stash(rf"\cfcode{{{escape_latex_code(inner)}}}")

    text = code_re.sub(repl_code, text)

    # 4. Bare https:// URLs
    bare_url_re = re.compile(r"https?://[^\s,;)<>]+")

    def repl_bare_url(m: re.Match[str]) -> str:
        url = m.group(0).rstrip(".")
        trailing = "." if m.group(0).endswith(".") else ""
        short = shorten_bare_url(url)
        rendered = escape_latex_code(short, allow_breaks=True)
        return stash(rf"\href{{{escape_url(url)}}}{{\ttfamily\small {rendered}}}") + trailing

    text = bare_url_re.sub(repl_bare_url, text)

    # 5. HTML <br> tags inside table cells
    text = re.sub(r"<br\s*/?>", lambda _: stash(r"\newline "), text, flags=re.IGNORECASE)

    # 6. Bold **...** and italic *...*
    bold_re = re.compile(r"\*\*(.+?)\*\*")
    italic_re = re.compile(r"(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)")

    # Apply escaping to remaining non-token text while preserving bold/italic markers
    def process_emphasis(segment: str) -> str:
        parts: list[str] = []
        pos = 0
        for m in bold_re.finditer(segment):
            if m.start() > pos:
                parts.append(process_italics(segment[pos : m.start()]))
            inner = process_italics(m.group(1))
            parts.append(rf"\textbf{{{inner}}}")
            pos = m.end()
        if pos < len(segment):
            parts.append(process_italics(segment[pos:]))
        return "".join(parts)

    def process_italics(segment: str) -> str:
        parts: list[str] = []
        pos = 0
        for m in italic_re.finditer(segment):
            if m.start() > pos:
                parts.append(escape_preserving_tokens(segment[pos : m.start()]))
            inner = escape_preserving_tokens(m.group(1))
            parts.append(rf"\textit{{{inner}}}")
            pos = m.end()
        if pos < len(segment):
            parts.append(escape_preserving_tokens(segment[pos:]))
        return "".join(parts)

    tok_re = re.compile(r"\x00TOK(\d+)\x00")

    def escape_preserving_tokens(segment: str) -> str:
        out: list[str] = []
        pos = 0
        for m in tok_re.finditer(segment):
            if m.start() > pos:
                out.append(escape_latex_text(segment[pos : m.start()]))
            out.append(m.group(0))
            pos = m.end()
        if pos < len(segment):
            out.append(escape_latex_text(segment[pos:]))
        return "".join(out)

    result = process_emphasis(text)

    # Restore stashed tokens (handle nested tokens cleanly)
    for _ in range(4):
        if "\x00TOK" not in result:
            break
        result = tok_re.sub(lambda m: tokens[int(m.group(1))], result)
    return result


def style_status_cell(raw_cell: str, rendered: str) -> str:
    """Apply subtle editorial semantic color to status/severity cells."""
    upper = raw_cell.upper()
    if any(k in upper for k in ["PENDING", "PARTIAL", "IN PROGRESS", "CONDITIONAL"]):
        return rf"\cfstatuswarn{{{rendered}}}"
    if any(k in upper for k in ["FAIL", "HIGH", "CRITICAL"]):
        return rf"\cfstatusfail{{{rendered}}}"
    if any(k in upper for k in ["PASS", "DONE", "VERIFIED FIXED", "COMPLETED"]):
        return rf"\cfstatuspass{{{rendered}}}"
    return rendered


def split_md_table_row(line: str) -> list[str]:
    """Split a Markdown table row into cells, ignoring escaped pipes."""
    stripped = line.strip()
    if stripped.startswith("|"):
        stripped = stripped[1:]
    if stripped.endswith("|"):
        stripped = stripped[:-1]
    cells: list[str] = []
    buf: list[str] = []
    escaped = False
    for ch in stripped:
        if escaped:
            buf.append(ch)
            escaped = False
        elif ch == "\\":
            buf.append(ch)
            escaped = True
        elif ch == "|":
            cells.append("".join(buf).strip())
            buf = []
        else:
            buf.append(ch)
    cells.append("".join(buf).strip())
    return cells


# Column widths for tables whose long text is not where the defaults below expect it.
TABLE_SPECS = {
    ("role", "name", "organization", "signature", "date"):
        "X[1.2,l] X[0.8,l] X[1,l] Q[c,wd=3.6cm] Q[c,wd=2.1cm]",
    ("story id", "story title", "priority", "planned sp", "acceptance criteria summary",
     "pr / commit ref", "execution status", "completed sp"):
        "Q[l,wd=1.4cm] X[1.5,l] Q[c,wd=1.3cm] Q[c,wd=1.5cm] X[2.6,l] X[1.3,l] Q[c,wd=2.0cm] Q[c,wd=1.9cm]",
    ("story id", "as a", "i want", "proven by", "ref", "status"):
        "Q[l,wd=1.4cm] X[1,l] X[2.8,l] X[1.5,l] X[1.1,l] Q[c,wd=1.5cm]",
    ("id", "severity", "what was wrong", "fixed in", "status"):
        "Q[l,wd=2.0cm] Q[l,wd=1.5cm] X[1,l] Q[l,wd=1.5cm] Q[c,wd=1.5cm]",
    ("id", "severity", "defect", "status"):
        "Q[l,wd=2.0cm] Q[l,wd=1.5cm] X[1,l] Q[c,wd=2.4cm]",
    ("id", "level", "what is checked", "steps", "expected", "actual", "status"):
        "Q[l,wd=2.0cm] Q[l,wd=1.9cm] X[1.5,l] X[1.5,l] X[1.1,l] X[1.1,l] Q[c,wd=1.7cm]",
    ("wbs / story", "task description", "planned effort", "planned completion", "actual completion", "result"):
        "Q[l,wd=1.6cm] X[1.6,l] X[1.3,l] X[1,l] X[1.2,l] X[1.1,l]",
    ("action id", "improvement", "owner", "done when"):
        "Q[l,wd=1.9cm] X[1.6,l] Q[l,wd=2.0cm] X[1.2,l]",
    ("action", "result"): "X[1,l] X[1.1,l]",
    ("item", "needed for"): "X[1.9,l] X[1,l]",
}


def choose_table_spec(headers: list[str], in_landscape: bool) -> tuple[str, bool, str, set[int]]:
    """
    Determine (colspec, needs_landscape, font_size_cmd, status_col_indices)
    based on column count and semantic header names.
    """
    n = len(headers)
    lower_headers = [h.lower() for h in headers]
    status_cols = {
        i
        for i, h in enumerate(lower_headers)
        if any(k in h for k in ["status", "severity"])
    }

    if tuple(lower_headers) in TABLE_SPECS:
        wide = n >= 6 and not in_landscape
        return TABLE_SPECS[tuple(lower_headers)], wide, r"\fontsize{7.8}{10}\selectfont", status_cols

    # 9-column tables: Test Case Matrix OR User Story Report
    if n == 9:
        if "test case id" in lower_headers[0]:
            colspec = (
                "Q[l,wd=1.8cm] Q[l,wd=2.1cm] X[1.35,l] X[1.05,l] "
                "X[1.05,l] X[1.45,l] X[1.35,l] X[1.55,l] Q[c,wd=1.75cm]"
            )
            return colspec, (not in_landscape), r"\fontsize{7.1}{9.2}\selectfont", status_cols
        # User Story Report (9 cols)
        colspec = (
            "Q[l,wd=1.35cm] X[1.25,l] Q[c,wd=1.1cm] Q[c,wd=1.15cm] "
            "X[0.85,l] X[2.55,l] X[1.15,l] X[1.05,l] Q[c,wd=1.3cm]"
        )
        return colspec, (not in_landscape), r"\fontsize{7.5}{9.6}\selectfont", status_cols

    # 8-column tables: Planned vs. Actual Report
    if n == 8:
        colspec = (
            "Q[l,wd=1.8cm] X[2.1,l] X[1.05,l] X[1.05,l] "
            "X[0.9,l] Q[l,wd=1.85cm] X[1.3,l] X[2.05,l]"
        )
        return colspec, (not in_landscape), r"\fontsize{7.5}{9.6}\selectfont", status_cols

    # 6-column tables: Defect Log OR Formal Sign-Off Block
    if n == 6:
        if "stakeholder" in lower_headers[0]:
            colspec = "X[1.1,l] X[1.0,l] X[1.05,l] X[1.2,l] Q[c,wd=3.0cm] Q[c,wd=2.1cm]"
            return colspec, False, r"\fontsize{7.5}{9.6}\selectfont", set()
        # Defect Log
        colspec = "Q[l,wd=1.85cm] Q[l,wd=1.9cm] Q[c,wd=1.3cm] X[3.2,l] Q[l,wd=2.0cm] Q[c,wd=1.9cm]"
        return colspec, False, r"\fontsize{7.8}{10}\selectfont", status_cols

    # 5-column tables: Retrospective Action Plan
    if n == 5:
        colspec = "Q[l,wd=1.65cm] X[2.4,l] Q[l,wd=1.8cm] X[1.65,l] X[1.15,l]"
        return colspec, False, r"\fontsize{8.0}{10.4}\selectfont", status_cols

    # 4-column tables: DoD Acceptance Gate OR Test Execution Summary
    if n == 4:
        if "gate" in lower_headers[0]:
            colspec = "Q[l,wd=1.35cm] X[1.85,l] X[1.8,l] X[0.95,c]"
            return colspec, False, r"\fontsize{7.5}{9.6}\selectfont", status_cols
        colspec = "X[1.35,l] X[1.05,l] X[1.35,l] X[1.25,l]"
        return colspec, False, r"\fontsize{8.1}{10.5}\selectfont", status_cols

    # 3-column tables: Underlying automated test counts
    if n == 3:
        colspec = "X[1.8,l] Q[c,wd=3.0cm] X[1.8,l]"
        return colspec, False, r"\fontsize{8.2}{10.6}\selectfont", status_cols

    # 2-column tables: Retrospective observations
    if n == 2:
        colspec = "Q[l,wd=3.5cm] X[1,l]"
        return colspec, False, r"\fontsize{8.4}{11}\selectfont", status_cols

    # Fallback
    colspec = " ".join(["X[1,l]"] * n)
    return colspec, (n >= 7 and not in_landscape), r"\fontsize{8.0}{10.4}\selectfont", status_cols


def render_table(
    headers: list[str],
    rows: list[list[str]],
    *,
    internal_links: dict[str, str] | None,
    already_landscape: bool,
    pending_heading: str | None = None,
) -> str:
    """Render a Markdown table as a polished booktabs-styled tabularray longtblr."""
    colspec, wrap_landscape, fontsize_cmd, status_cols = choose_table_spec(
        headers, already_landscape
    )

    lines: list[str] = []
    if wrap_landscape:
        lines.append(r"\begin{landscape}")
        if pending_heading:
            lines.append(pending_heading)

    lines.append("{")
    lines.append(fontsize_cmd)
    # Compact rowsep for DoD / Sign-Off / Summary tables to prevent 1-line orphan spills
    is_compact_tbl = (
        (len(headers) == 4 and ("gate" in headers[0].lower() or "metric" in headers[0].lower()))
        or (len(headers) == 6 and "stakeholder" in headers[0].lower())
    )
    rowsep_val = "2.5pt" if is_compact_tbl else "3.3pt"
    lines.append(r"\begin{longtblr}[")
    lines.append(r"  caption = {},")
    lines.append(r"  entry = none,")
    lines.append(r"  label = none,")
    lines.append(r"]{")
    lines.append(f"  colspec = {{{colspec}}},")
    lines.append(r"  width = \linewidth,")
    lines.append(r"  rowhead = 1,")
    lines.append(r"  measure = vbox,")
    lines.append(f"  rowsep = {rowsep_val},")
    lines.append(r"  colsep = 4.5pt,")
    lines.append(r"  hline{1} = {0.8pt, cfInk},")
    lines.append(r"  hline{2} = {0.45pt, cfStrongRule},")
    lines.append(r"  hline{3-Y} = {0.25pt, cfRule},")
    lines.append(r"  hline{Z} = {0.8pt, cfInk},")
    lines.append(r"  row{1} = {bg=cfSand, fg=cfInk, font=\cfmedium},")
    lines.append(r"  cells = {valign=t},")
    # Subtle warm tint for TOTAL row if last row starts with TOTAL
    if rows and "TOTAL" in rows[-1][0].upper():
        lines.append(r"  hline{Y} = {0.5pt, cfStrongRule},")
        lines.append(r"  row{Z} = {bg=cfSand, fg=cfInk},")
    lines.append(r"}")

    # Header row
    hdr_cells = [format_inline(h, internal_links=internal_links) for h in headers]
    lines.append("  " + " & ".join(hdr_cells) + r" \\")

    # Body rows
    for row in rows:
        # Pad or trim to match header count
        padded = row + [""] * max(0, len(headers) - len(row))
        padded = padded[: len(headers)]
        rendered_cells: list[str] = []
        for idx, raw in enumerate(padded):
            cell_tex = format_inline(raw, internal_links=internal_links)
            if idx in status_cols:
                cell_tex = style_status_cell(raw, cell_tex)
            rendered_cells.append(cell_tex)
        lines.append("  " + " & ".join(rendered_cells) + r" \\")

    lines.append(r"\end{longtblr}")
    lines.append("}")

    if wrap_landscape:
        lines.append(r"\end{landscape}")

    return "\n".join(lines)


def markdown_to_latex_body(
    md_text: str,
    *,
    internal_links: dict[str, str] | None = None,
    heading_offset: int = 0,
    already_landscape: bool = False,
    skip_first_h1: bool = True,
) -> tuple[str, str]:
    """
    Parse Markdown into clean LaTeX body text.
    Returns (first_h1_title, latex_body).
    heading_offset=0: ## -> \\section*, ### -> \\subsection*
    heading_offset=1: ## -> \\subsection, ### -> \\subsubsection
    """
    lines = md_text.splitlines()
    out: list[str] = []
    first_h1 = ""
    i = 0
    n = len(lines)

    def make_heading(level: int, title_raw: str) -> str:
        title_tex = format_inline(title_raw, internal_links=internal_links)
        # Strip leading manual numbering like "1. " when heading_offset == 1 so subsections stay clean
        if heading_offset == 1:
            if level == 2:
                return rf"\subsection*{{{title_tex}}}"
            return rf"\subsubsection*{{{title_tex}}}"
        else:
            if level == 2:
                return rf"\section*{{{title_tex}}}"
            return rf"\subsection*{{{title_tex}}}"

    while i < n:
        line = lines[i]
        stripped = line.strip()

        # Blank line
        if not stripped:
            i += 1
            continue

        # H1 heading
        if stripped.startswith("# ") and not stripped.startswith("##"):
            h1_text = stripped[2:].strip()
            if not first_h1:
                first_h1 = h1_text
                if skip_first_h1:
                    i += 1
                    continue
            out.append(make_heading(2, h1_text))
            i += 1
            continue

        # Horizontal rule ---
        if re.fullmatch(r"-{3,}", stripped):
            out.append(r"\cfdivider")
            i += 1
            continue

        # Display math $$...$$
        if stripped.startswith("$$"):
            if stripped.endswith("$$") and len(stripped) > 4:
                math_inner = stripped[2:-2].strip()
                out.append(r"\[" + "\n  " + math_inner + "\n" + r"\]")
                i += 1
                continue
            math_lines: list[str] = []
            i += 1
            while i < n and not lines[i].strip().startswith("$$"):
                math_lines.append(lines[i])
                i += 1
            out.append(r"\[" + "\n" + "\n".join(math_lines) + "\n" + r"\]")
            i += 1
            continue

        # Fenced code block ```...```
        if stripped.startswith("```"):
            lang = stripped[3:].strip() or "Shell"
            code_lines: list[str] = []
            i += 1
            while i < n and not lines[i].strip().startswith("```"):
                code_lines.append(lines[i])
                i += 1
            i += 1  # consume closing ```
            box_title = "Reproducible Verification Commands" if lang == "bash" else lang.upper()
            formatted_code = r"\\".join(
                escape_latex_code(cl, allow_breaks=True) for cl in code_lines
            )
            out.append(
                rf"\begin{{cfcodebox}}[{box_title}]"
                + "\n"
                + formatted_code
                + "\n"
                + r"\end{cfcodebox}"
            )
            continue

        # Blockquote > ...
        if stripped.startswith("> "):
            quote_lines: list[str] = []
            while i < n and lines[i].strip().startswith("> "):
                quote_lines.append(lines[i].strip()[2:])
                i += 1
            body = format_inline(" ".join(quote_lines), internal_links=internal_links)
            out.append(r"\begin{cfcallout}" + "\n" + body + "\n" + r"\end{cfcallout}")
            continue

        # H2 / H3 headings — peek ahead to see if next non-blank block is a wide table needing landscape
        if stripped.startswith("## ") or stripped.startswith("### "):
            level = 2 if stripped.startswith("## ") else 3
            heading_text = stripped[level + 1 :].strip()
            heading_cmd = make_heading(level, heading_text)

            # Peek ahead for immediate wide table so heading lands ON the landscape page!
            j = i + 1
            while j < n and not lines[j].strip():
                j += 1
            if (
                j + 1 < n
                and lines[j].strip().startswith("|")
                and re.match(r"^\|?[\s:\-|]+\|?$", lines[j + 1].strip())
            ):
                peek_headers = split_md_table_row(lines[j])
                _, needs_land, _, _ = choose_table_spec(peek_headers, already_landscape)
                if needs_land:
                    # Parse table right here and place heading inside landscape environment
                    tbl_rows: list[list[str]] = []
                    k = j + 2
                    while k < n and lines[k].strip().startswith("|"):
                        tbl_rows.append(split_md_table_row(lines[k]))
                        k += 1
                    out.append(
                        render_table(
                            peek_headers,
                            tbl_rows,
                            internal_links=internal_links,
                            already_landscape=already_landscape,
                            pending_heading=heading_cmd,
                        )
                    )
                    i = k
                    continue
                if len(peek_headers) == 6 and "stakeholder" in peek_headers[0].lower():
                    # Keep the Formal Sign-Off heading glued to its 4-row signature table
                    out.append(r"\needspace{14\baselineskip}")

            out.append(heading_cmd)
            i += 1
            continue

        # Markdown Table
        if (
            stripped.startswith("|")
            and i + 1 < n
            and re.match(r"^\|?[\s:\-|]+\|?$", lines[i + 1].strip())
        ):
            headers = split_md_table_row(lines[i])
            i += 2
            rows: list[list[str]] = []
            while i < n and lines[i].strip().startswith("|"):
                rows.append(split_md_table_row(lines[i]))
                i += 1
            out.append(
                render_table(
                    headers,
                    rows,
                    internal_links=internal_links,
                    already_landscape=already_landscape,
                )
            )
            continue

        # Unordered list (- ... with optional 2-space nested items)
        if re.match(r"^- ", line):
            list_tex = [r"\begin{itemize}"]
            in_nested = False
            while i < n and (re.match(r"^- ", lines[i]) or re.match(r"^  - ", lines[i])):
                if lines[i].startswith("  - "):
                    if not in_nested:
                        list_tex.append(r"  \begin{itemize}")
                        in_nested = True
                    item_txt = format_inline(lines[i][4:].strip(), internal_links=internal_links)
                    list_tex.append(rf"    \item {item_txt}")
                else:
                    if in_nested:
                        list_tex.append(r"  \end{itemize}")
                        in_nested = False
                    item_txt = format_inline(lines[i][2:].strip(), internal_links=internal_links)
                    list_tex.append(rf"  \item {item_txt}")
                i += 1
            if in_nested:
                list_tex.append(r"  \end{itemize}")
            list_tex.append(r"\end{itemize}")
            out.append("\n".join(list_tex))
            continue

        # Ordered list (1. ... with optional 3-space nested bullets)
        if re.match(r"^\d+\.\s+", line):
            list_tex = [r"\begin{enumerate}"]
            in_nested = False
            while i < n and (
                re.match(r"^\d+\.\s+", lines[i]) or re.match(r"^\s{2,4}- ", lines[i])
            ):
                if re.match(r"^\s{2,4}- ", lines[i]):
                    if not in_nested:
                        list_tex.append(r"  \begin{itemize}")
                        in_nested = True
                    item_txt = format_inline(
                        re.sub(r"^\s+- ", "", lines[i]).strip(),
                        internal_links=internal_links,
                    )
                    list_tex.append(rf"    \item {item_txt}")
                else:
                    if in_nested:
                        list_tex.append(r"  \end{itemize}")
                        in_nested = False
                    item_txt = format_inline(
                        re.sub(r"^\d+\.\s+", "", lines[i]).strip(),
                        internal_links=internal_links,
                    )
                    list_tex.append(rf"  \item {item_txt}")
                i += 1
            if in_nested:
                list_tex.append(r"  \end{itemize}")
            list_tex.append(r"\end{enumerate}")
            out.append("\n".join(list_tex))
            continue

        # Regular paragraph
        para_lines: list[str] = []
        while (
            i < n
            and lines[i].strip()
            and not lines[i].strip().startswith(("#", "|", "> ", "```", "$$", "---"))
            and not re.match(r"^(- |\d+\.\s+)", lines[i])
        ):
            para_lines.append(lines[i].strip())
            i += 1
        out.append(format_inline(" ".join(para_lines), internal_links=internal_links))

    return first_h1, "\n\n".join(out)


def extract_sprint_kpis(sprint_dir: Path, ordered_docs: list[tuple[str, Path]]) -> dict[str, str]:
    """Extract live executive KPIs dynamically from the sprint's Markdown files."""
    sprint_num = re.search(r"(\d+)$", sprint_dir.name)
    num_str = sprint_num.group(1) if sprint_num else "X"

    kpis = {
        "sprint_num": num_str,
        "sprint_title": f"Sprint {num_str} Closure Pack",
        "subtitle": f"CoreFlow v0.2.0-alpha — Week {num_str} Engineering & Quality Assurance Dossier",
        "velocity_val": "20 / 20 SP",
        "velocity_sub": "Sprint backlog attainment",
        "pass_rate_val": "100.00%",
        "pass_rate_sub": "Test Pass Rate",
        "hours_val": "40.0 / 40.0h",
        "hours_sub": "0.00% effort variance",
        "status_val": "Verified",
        "status_sub": "GitHub Actions CI Green",
        "branch": "kit/v0.2.0-alpha",
        "scope": "CoreFlow v0.2.0-alpha (Payroll App Out of Scope)",
        "month": "December 2026",
        "reviewer": "Nelson Tung Lumbres (Stellar Philippines)",
    }
    if num_str == "3":
        kpis["month"] = "January 2027"

    doc_map = {key: path.read_text(encoding="utf-8") for key, path in ordered_docs}

    # Release notes subtitle (clean parenthetical summary without redundant "Sprint N Release Notes")
    rn = doc_map.get("release-notes", "")
    m_h1 = re.search(r"^#\s+(.+)$", rn, re.MULTILINE)
    if m_h1:
        raw_sub = m_h1.group(1).replace("CoreFlow — ", "").strip()
        m_paren = re.search(r"\((.+)\)\s*$", raw_sub)
        kpis["subtitle"] = m_paren.group(1).strip() if m_paren else raw_sub

    # Velocity from user-story-report.md TOTAL row
    us = doc_map.get("user-story-report", "")
    m_sp = re.search(r"\*\*(\d+\s*/\s*\d+\s*SP)\*\*", us)
    if m_sp:
        kpis["velocity_val"] = m_sp.group(1)
        nums = re.findall(r"\d+", m_sp.group(1))
        if len(nums) == 2 and int(nums[1]) > 0:
            pct = int(nums[0]) / int(nums[1]) * 100
            kpis["velocity_sub"] = f"{pct:.0f}% attainment"

    # Test Pass Rate from test-case-report.md
    tc = doc_map.get("test-case-report", "")
    m_pr = re.search(
        r"Test Pass Rate.*?\|\s*\*\*([0-9.]+%)\s*\(`([^`]+)`\)\*\*",
        tc,
    )
    if m_pr:
        kpis["pass_rate_val"] = m_pr.group(1)
        expr = re.sub(r"\s+", "", m_pr.group(2).replace("× 100", "").replace("×100", ""))
        parts_ratio = expr.split("/")
        if len(parts_ratio) == 2:
            kpis["pass_rate_sub"] = f"{parts_ratio[0]} of {parts_ratio[1]} executed"
        else:
            kpis["pass_rate_sub"] = f"{expr} executed"

    # Hours & Variance from planned-vs-actual.md TOTAL (or REVISED TOTAL) row
    pva = doc_map.get("planned-vs-actual", "")
    m_pva = re.search(
        r"\|\s*\*\*(?:REVISED\s+)?TOTAL\*\*.*?\|\s*\*\*([0-9.]+)\s*hrs.*?\*\*\s*\|\s*\*\*([0-9.]+)\s*hrs.*?\*\*\s*\|\s*\*\*([^*]+)\*\*",
        pva,
    )
    if m_pva:
        kpis["hours_val"] = f"{m_pva.group(2)} h"
        var_pct = re.search(r"\(([^)]+)\)", m_pva.group(3))
        var_str = var_pct.group(1) if var_pct else m_pva.group(3).strip()
        kpis["hours_sub"] = f"of {m_pva.group(1)} h planned ({var_str} var.)"

    if "Actual hours were not tracked" in pva:
        kpis["hours_val"] = "Not tracked"
        kpis["hours_sub"] = "40.0 h planned"

    # CI / Release status from sprint-sign-off.md
    so = doc_map.get("sprint-sign-off", "")
    if "PENDING npm PUBLISH" in so:
        kpis["status_val"] = "crates.io Live"
        kpis["status_sub"] = "PR #17 merged · npm pending"
    elif "#31 to #42" in so:
        kpis["status_val"] = "coreflow.asia Live"
        kpis["status_sub"] = "PRs #28–#42 merged"
    elif "PR #26" in so:
        kpis["status_val"] = "coreflow.asia Live"
        kpis["status_sub"] = "PRs #18–#28 merged"
    elif "PR #24" in so:
        kpis["status_val"] = "coreflow.asia Live"
        kpis["status_sub"] = "PRs #18–#24 merged · CI green"
    elif "19/19" in so or "PR #18" in so:
        kpis["status_val"] = "PR #18 Merged"
        kpis["status_sub"] = "19 of 19 CI checks passed"

    # An open sprint never shows as complete on the cover.
    m_open = re.search(r"\*\*Sprint status:\*\* In progress\. The sprint ends on ([^.]+)\.", so)
    if m_open:
        kpis["status_val"] = "In progress"
        kpis["status_sub"] = f"Ends {m_open.group(1)}"
        kpis["velocity_sub"] = "Built so far"
        kpis["pass_rate_sub"] += " so far"

    return kpis


def discover_sprint_docs(sprint_dir: Path) -> list[tuple[str, str, Path]]:
    """Return ordered list of (key, section_title, md_path) for a sprint directory."""
    md_files = sorted(sprint_dir.glob("*.md"))
    found: list[tuple[str, str, Path]] = []
    used: set[Path] = set()
    for prefix, title in DOC_ORDER_PATTERNS:
        for p in md_files:
            if p.stem.startswith(prefix) and p not in used:
                found.append((prefix, title, p))
                used.add(p)
                break
    for p in md_files:
        if p not in used:
            found.append((p.stem, p.stem.replace("-", " ").title(), p))
    return found


def build_bound_tex(sprint_dir: Path, docs: list[tuple[str, str, Path]]) -> str:
    """Generate the complete XeLaTeX source for the bound Sprint Closure Pack PDF."""
    kpis = extract_sprint_kpis(sprint_dir, [(k, p) for k, _, p in docs])
    snum = kpis["sprint_num"]

    # Map relative filenames inside sprint-N to internal hypertarget anchors
    internal_links: dict[str, str] = {}
    for key, _, md_path in docs:
        internal_links[md_path.name] = f"doc:{key}"

    doc_title = f"CoreFlow — Sprint {snum} Closure Pack"
    tex_parts: list[str] = [
        r"\documentclass[10pt,a4paper]{article}",
        r"\usepackage{coreflow-sprint}",
        rf"\renewcommand{{\cfsprintlabel}}{{CoreFlow v0.2.0-alpha}}",
        rf"\renewcommand{{\cfdoclabel}}{{Sprint {snum} Report}}",
        rf"\hypersetup{{pdftitle={{CoreFlow - Sprint {snum} Report}}, pdfauthor={{Arjay Rosel}}}}",
        r"\begin{document}",
        r"\thispagestyle{plain}",
        "",
        r"% === EDITORIAL TITLE PAGE ===",
        r"\vspace*{14mm}",
        rf"{{\fontsize{{9}}{{11}}\selectfont\cfmedium\color{{cfAccent}}CoreFlow \textperiodcentered{{}} v0.2.0-alpha}}\par",
        r"\vspace{8pt}",
        rf"{{\fontsize{{32}}{{36}}\selectfont\cfserif\color{{cfInk}}Sprint {snum} Report}}\par",
        r"\vspace{6pt}",
        rf"{{\fontsize{{12}}{{17}}\selectfont\color{{cfStone}}{format_inline(kpis['subtitle'])}}}\par",
        r"\vspace{14pt}",
        r"{\fontsize{8.8}{12}\selectfont\color{cfMuted}Arjay Rosel \textperiodcentered{} " + kpis["month"] + r" \textperiodcentered{} \href{https://github.com/r-json/CoreFlow}{github.com/r-json/CoreFlow} \textperiodcentered{} \cfcode{kit/v0.2.0-alpha}}\par",
        r"\vspace{20pt}",
        "",
        r"% === UNBOXED EDITORIAL METRIC STRIP ===",
        r"\noindent\begin{tblr}{colspec={X[1] X[1] X[1] X[1]}, colsep=8pt, leftsep=0pt, rightsep=0pt, rowsep=0pt}",
        rf"  \cfmetric{{Velocity}}{{{escape_latex_text(kpis['velocity_val'])}}}{{{escape_latex_text(kpis['velocity_sub'])}}} &",
        rf"  \cfmetric{{Test Pass Rate}}{{{escape_latex_text(kpis['pass_rate_val'])}}}{{{escape_latex_text(kpis['pass_rate_sub'])}}} &",
        rf"  \cfmetric{{Effort}}{{{escape_latex_text(kpis['hours_val'])}}}{{{escape_latex_text(kpis['hours_sub'])}}} &",
        rf"  \cfmetric{{Status}}{{{escape_latex_text(kpis['status_val'])}}}{{{escape_latex_text(kpis['status_sub'])}}} \\",
        r"\end{tblr}",
        r"\vspace{22pt}",
        "",
        r"% === MINIMAL METADATA BLOCK ===",
        r"{\fontsize{8.4}{12}\selectfont",
        r"\begin{tblr}{",
        r"  colspec = {Q[l,wd=3.2cm] X[1,l]},",
        r"  width = \linewidth,",
        r"  rowsep = 4pt,",
        r"  colsep = 4pt,",
        r"  leftsep = 0pt,",
        r"  hline{1} = {0.6pt, cfStrongRule},",
        r"  hline{2-Y} = {0.25pt, cfRule},",
        r"  hline{Z} = {0.6pt, cfStrongRule},",
        r"  column{1} = {fg=cfMuted, font=\cfmedium},",
        r"}",
        r"  Scope & CoreFlow \cfcode{v0.2.0-alpha} (Stellar Testnet; reference payroll app out of scope) \\",
        r"  Maintainer & Arjay Rosel (\cfcode{@r-json}) \\",
        r"  Noted by & " + kpis["reviewer"] + r" \\",
        r"  Source & \cfcode{docs/" + escape_latex_code(sprint_dir.name) + r"/*.md} (typeset via XeLaTeX) \\",
        r"\end{tblr}",
        r"}",
        r"\vspace{22pt}",
        "",
        r"% === CONTENTS ===",
        r"{\cfserif\fontsize{14}{17}\selectfont\color{cfInk}Contents}\par",
        r"\vspace{4pt}{\color{cfRule}\hrule height 0.5pt}\par\vspace{4pt}",
        r"\makeatletter\@starttoc{toc}\makeatother",
        r"\newpage",
    ]

    for idx, (key, section_title, md_path) in enumerate(docs, start=1):
        md_text = md_path.read_text(encoding="utf-8")
        # User Story Report & Planned vs. Actual Report are entirely wide tables:
        # start them cleanly on a landscape page so section heading + metadata + table stay together!
        starts_landscape = key in STANDALONE_LANDSCAPE_STEMS

        if idx > 1 and not starts_landscape:
            tex_parts.append(r"\clearpage")

        if starts_landscape:
            tex_parts.append(r"\begin{landscape}")

        tex_parts.append(rf"\hypertarget{{doc:{key}}}{{}}")
        tex_parts.append(rf"\section{{{escape_latex_text(section_title)}}}")

        _, body_tex = markdown_to_latex_body(
            md_text,
            internal_links=internal_links,
            heading_offset=1,
            already_landscape=starts_landscape,
            skip_first_h1=True,
        )
        tex_parts.append(body_tex)

        if starts_landscape:
            tex_parts.append(r"\end{landscape}")

    tex_parts.append(r"\end{document}")
    return "\n".join(tex_parts) + "\n"


def build_standalone_tex(sprint_dir: Path, key: str, section_title: str, md_path: Path) -> str:
    """Generate XeLaTeX source for a single standalone sprint document PDF."""
    sprint_num = re.search(r"(\d+)$", sprint_dir.name)
    snum = sprint_num.group(1) if sprint_num else "X"
    is_landscape = key in STANDALONE_LANDSCAPE_STEMS

    md_text = md_path.read_text(encoding="utf-8")
    h1_title, body_tex = markdown_to_latex_body(
        md_text,
        internal_links=None,
        heading_offset=0,
        already_landscape=is_landscape,
        skip_first_h1=True,
    )
    display_title = h1_title or f"CoreFlow — Sprint {snum} {section_title}"

    geom_override = (
        r"\geometry{a4paper,landscape,top=13mm,bottom=13mm,left=14mm,right=14mm,headheight=18pt,headsep=5mm,footskip=8mm}"
        "\n"
        r"\fancyhfoffset{0pt}"
        if is_landscape
        else ""
    )

    parts = [
        r"\documentclass[10pt,a4paper]{article}",
        r"\usepackage{coreflow-sprint}",
        geom_override,
        rf"\renewcommand{{\cfsprintlabel}}{{CoreFlow v0.2.0-alpha}}",
        rf"\renewcommand{{\cfdoclabel}}{{Sprint {snum} \textperiodcentered{{}} {escape_latex_text(section_title)}}}",
        rf"\hypersetup{{pdftitle={{CoreFlow - Sprint {snum} {section_title}}}, pdfauthor={{Arjay Rosel}}}}",
        r"\begin{document}",
        rf"\cfstandaloneheader{{CoreFlow v0.2.0-alpha \textperiodcentered{{}} Sprint {snum}}}{{{format_inline(display_title)}}}{{Branch \cfcode{{kit/v0.2.0-alpha}} \textperiodcentered{{}} \cfcode{{docs/{escape_latex_code(sprint_dir.name)}/{escape_latex_code(md_path.name)}}}}}",
        body_tex,
        r"\end{document}",
    ]
    return "\n".join(p for p in parts if p) + "\n"


def compile_xelatex(tex_content: str, output_pdf: Path, save_tex: Path | None = None) -> tuple[int, list[str]]:
    """Compile LaTeX source with XeLaTeX (2 passes) into output_pdf and report pages & bad overfulls."""
    if save_tex is not None:
        save_tex.parent.mkdir(parents=True, exist_ok=True)
        save_tex.write_text(tex_content, encoding="utf-8")

    output_pdf.parent.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory(prefix="coreflow-xelatex-") as tmp:
        tmp_path = Path(tmp)
        tex_file = tmp_path / (output_pdf.stem + ".tex")
        tex_file.write_text(tex_content, encoding="utf-8")

        env = os.environ.copy()
        existing_inputs = env.get("TEXINPUTS", "")
        env["TEXINPUTS"] = f"{LATEX_STYLE_DIR}//:{existing_inputs}"

        cmd = [
            "xelatex",
            "-interaction=nonstopmode",
            "-halt-on-error",
            f"-output-directory={tmp_path}",
            str(tex_file),
        ]
        for pass_num in (1, 2):
            res = subprocess.run(
                cmd,
                cwd=tmp_path,
                env=env,
                capture_output=True,
                text=True,
            )
            if res.returncode != 0:
                log_file = tmp_path / (output_pdf.stem + ".log")
                tail = ""
                if log_file.exists():
                    tail = "\n".join(log_file.read_text(errors="replace").splitlines()[-45:])
                raise RuntimeError(
                    f"XeLaTeX failed on {output_pdf.name} (pass {pass_num}):\n{tail}\n{res.stdout[-1500:]}"
                )

        built_pdf = tmp_path / (output_pdf.stem + ".pdf")
        shutil.copy2(built_pdf, output_pdf)

        # Inspect log for significant Overfull \hbox (> 12pt)
        overfulls: list[str] = []
        log_file = tmp_path / (output_pdf.stem + ".log")
        if log_file.exists():
            for line in log_file.read_text(errors="replace").splitlines():
                m = re.search(r"Overfull \\hbox \(([0-9.]+)pt too wide\)", line)
                if m and float(m.group(1)) > 12.0:
                    overfulls.append(line.strip())

        # Count pages via pdfinfo
        info = subprocess.run(
            ["pdfinfo", str(output_pdf)], capture_output=True, text=True, check=True
        )
        m_pages = re.search(r"Pages:\s+(\d+)", info.stdout)
        pages = int(m_pages.group(1)) if m_pages else 0
        return pages, overfulls


def build_signed_pack(sprint_dir: Path, out_dir: Path) -> None:
    """Build only the bound pack, with the signature, outside the repository's docs."""
    snum = re.sub(r"\D", "", sprint_dir.name)
    out_dir.mkdir(parents=True, exist_ok=True)
    pdf = out_dir / f"Sprint {snum} Closure Deliverable.pdf"
    pages, _ = compile_xelatex(build_bound_tex(sprint_dir, discover_sprint_docs(sprint_dir)), pdf)
    print(f"  [SIGNED] {pdf}  ({pages} pages)")


def build_sprint(sprint_dir: Path) -> None:
    docs = discover_sprint_docs(sprint_dir)
    if not docs:
        print(f"Skipping {sprint_dir}: no .md files found")
        return

    sprint_num = re.search(r"(\d+)$", sprint_dir.name)
    snum = sprint_num.group(1) if sprint_num else sprint_dir.name

    print(f"\n=== Building LaTeX PDFs for {sprint_dir.name} ({len(docs)} documents) ===")

    # 1. Bound Sprint Closure Pack PDF
    bound_name = f"CoreFlow-Sprint-{snum}-Closure-Pack"
    bound_tex = build_bound_tex(sprint_dir, docs)
    bound_pdf = sprint_dir / f"{bound_name}.pdf"
    bound_tex_out = sprint_dir / "latex" / f"{bound_name}.tex"
    pages, overfulls = compile_xelatex(bound_tex, bound_pdf, save_tex=bound_tex_out)
    size_kb = bound_pdf.stat().st_size / 1024
    print(f"  [PACK] {bound_pdf.relative_to(REPO_ROOT)}  ({pages} pages, {size_kb:.1f} KB)")
    for ov in overfulls:
        print(f"         WARN: {ov}")

    # 2. Individual standalone PDFs (docs/sprint-N/pdf/<stem>.pdf)
    pdf_dir = sprint_dir / "pdf"
    for key, section_title, md_path in docs:
        st_tex = build_standalone_tex(sprint_dir, key, section_title, md_path)
        st_pdf = pdf_dir / f"{md_path.stem}.pdf"
        pages, overfulls = compile_xelatex(st_tex, st_pdf)
        size_kb = st_pdf.stat().st_size / 1024
        print(f"  [DOC ] {st_pdf.relative_to(REPO_ROOT)}  ({pages} pages, {size_kb:.1f} KB)")
        for ov in overfulls:
            print(f"         WARN: {ov}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Build XeLaTeX PDFs for CoreFlow sprints.")
    parser.add_argument(
        "--sprint",
        help="Optional single sprint directory name (e.g., sprint-1). Defaults to all docs/sprint-*.",
    )
    parser.add_argument("--signature", type=Path, help="PNG of the signer's signature. Needs --out.")
    parser.add_argument("--out", type=Path, help="Folder for the signed packs.")
    args = parser.parse_args()
    if (args.signature is None) != (args.out is None):
        parser.error("--signature and --out go together")

    if args.sprint:
        targets = [DOCS_DIR / args.sprint]
    else:
        targets = sorted(p for p in DOCS_DIR.glob("sprint-*") if p.is_dir())

    if not targets:
        print("No docs/sprint-* directories found.", file=sys.stderr)
        return 1

    if args.signature:
        global SIGNATURE
        SIGNATURE = args.signature.resolve(strict=True)
        if args.out.resolve().is_relative_to(DOCS_DIR.resolve()):
            parser.error("--out must be outside docs/, which is public")
        for sprint_dir in targets:
            build_signed_pack(sprint_dir, args.out)
        return 0

    for sprint_dir in targets:
        build_sprint(sprint_dir)

    print("\nAll sprint LaTeX PDFs built successfully.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
