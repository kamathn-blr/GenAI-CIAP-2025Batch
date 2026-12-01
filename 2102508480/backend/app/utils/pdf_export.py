from io import BytesIO
from typing import Any, Dict, List
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


def build_project_report_pdf(report_data: Dict[str, Any]) -> bytes:
    """Generate a clean, branded PDF report from structured project analytics/summary data."""
    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=letter,
        leftMargin=44,
        rightMargin=44,
        topMargin=44,
        bottomMargin=44,
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "TeamMateTitle",
        parent=styles["Heading1"],
        fontSize=20,
        textColor=colors.HexColor("#15162B"),
        spaceAfter=6,
    )
    subtitle_style = ParagraphStyle(
        "TeamMateSubtitle",
        parent=styles["Normal"],
        fontSize=10,
        textColor=colors.HexColor("#6257E8"),
        spaceAfter=14,
    )
    h2_style = ParagraphStyle(
        "TeamMateH2",
        parent=styles["Heading2"],
        fontSize=13,
        textColor=colors.HexColor("#15162B"),
        spaceBefore=12,
        spaceAfter=6,
    )
    body_style = ParagraphStyle(
        "TeamMateBody",
        parent=styles["Normal"],
        fontSize=10,
        leading=14,
        textColor=colors.HexColor("#334155"),
    )

    story: List[Any] = []
    project_name = report_data.get("project_name", "Project Report")
    story.append(Paragraph(f"TeamMate AI — {project_name}", title_style))
    story.append(
        Paragraph(
            f"Status: {report_data.get('status', 'Active')} | Priority: {report_data.get('priority', 'Medium')} | Completion: {report_data.get('completion_percentage', 0)}%",
            subtitle_style,
        )
    )

    if report_data.get("overview"):
        story.append(Paragraph("Executive Summary", h2_style))
        story.append(Paragraph(str(report_data["overview"]).replace("\n", "<br/>"), body_style))
        story.append(Spacer(1, 8))

    stats = report_data.get("stats") or {}
    if stats:
        story.append(Paragraph("Task Metrics", h2_style))
        table_data = [
            ["Total Tasks", "Completed", "In Progress", "In Review", "To Do", "Overdue"],
            [
                str(stats.get("total_tasks", 0)),
                str(stats.get("completed_tasks", 0)),
                str(stats.get("in_progress_tasks", 0)),
                str(stats.get("in_review_tasks", 0)),
                str(stats.get("todo_tasks", 0)),
                str(stats.get("overdue_tasks", 0)),
            ],
        ]
        table = Table(table_data, colWidths=[85, 85, 85, 85, 80, 80])
        table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#6257E8")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, -1), 9),
                    ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                    ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                    ("BACKGROUND", (0, 1), (-1, 1), colors.HexColor("#F7F7FC")),
                    ("TOPPADDING", (0, 0), (-1, -1), 6),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                ]
            )
        )
        story.append(table)
        story.append(Spacer(1, 10))

    member_stats = report_data.get("member_breakdown") or []
    if member_stats:
        story.append(Paragraph("Member Contributions", h2_style))
        rows = [["Member", "Assigned", "Completed", "Pending", "Overdue"]]
        for m in member_stats:
            rows.append(
                [
                    str(m.get("name", "Unassigned")),
                    str(m.get("total_tasks", 0)),
                    str(m.get("completed_tasks", 0)),
                    str(m.get("pending_tasks", 0)),
                    str(m.get("overdue_tasks", 0)),
                ]
            )
        m_table = Table(rows, colWidths=[180, 80, 80, 80, 80])
        m_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#15162B")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, -1), 9),
                    ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ]
            )
        )
        story.append(m_table)
        story.append(Spacer(1, 10))

    risks = report_data.get("risks") or []
    if risks:
        story.append(Paragraph("Identified Risks & Recommendations", h2_style))
        for r in risks:
            story.append(
                Paragraph(
                    f"<b>[{r.get('severity', 'Medium')}] {r.get('title', 'Risk')}:</b> {r.get('description', '')} "
                    f"<i>Action: {r.get('recommendation', '')}</i>",
                    body_style,
                )
            )
            story.append(Spacer(1, 4))

    next_steps = report_data.get("next_steps") or []
    if next_steps:
        story.append(Paragraph("Recommended Next Steps", h2_style))
        for step in next_steps:
            story.append(Paragraph(f"• {step}", body_style))

    doc.build(story)
    buffer.seek(0)
    return buffer.read()
