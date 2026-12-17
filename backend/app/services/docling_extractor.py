"""PDF text extraction using Docling and metadata-preserving semantic chunking."""

from dataclasses import dataclass
from pathlib import Path
from typing import List, Optional, Tuple

from app.config import get_settings


@dataclass
class ExtractedSectionBlock:
    text: str
    page_number: Optional[int]
    section_title: Optional[str]


@dataclass
class DocumentChunk:
    chunk_index: int
    text: str
    page_number: Optional[int]
    section_title: Optional[str]
    token_count: int


_converter = None


def _get_docling_converter():
    """Lazily initialize Docling DocumentConverter to avoid slow startup imports."""
    global _converter
    if _converter is None:
        from docling.document_converter import DocumentConverter

        _converter = DocumentConverter()
    return _converter


def extract_pdf_blocks_with_docling(file_path: str) -> Tuple[List[ExtractedSectionBlock], int]:
    """
    Extract text blocks from a PDF using Docling while preserving page numbers and section headings.

    Returns:
        Tuple of (list of ExtractedSectionBlock, total page count)
    """
    path = Path(file_path)
    if not path.exists():
        raise FileNotFoundError(f"PDF file not found: {file_path}")

    converter = _get_docling_converter()
    result = converter.convert(str(path))
    dl_doc = result.document

    page_count = len(dl_doc.pages) if getattr(dl_doc, "pages", None) else 0
    blocks: List[ExtractedSectionBlock] = []
    current_section: Optional[str] = None

    # Walk document items in reading order via iterate_items()
    for item, _level in dl_doc.iterate_items():
        label = str(getattr(item, "label", "")).lower()
        prov_list = getattr(item, "prov", None) or []
        page_no = getattr(prov_list[0], "page_no", None) if prov_list else None
        if page_no and page_no > page_count:
            page_count = page_no

        # Extract text depending on item type (text item vs table item)
        text = ""
        if hasattr(item, "export_to_markdown") and "table" in label:
            try:
                text = item.export_to_markdown(doc=dl_doc)
            except TypeError:
                text = item.export_to_markdown()
        elif hasattr(item, "text") and item.text:
            text = item.text.strip()

        if not text:
            continue

        # Update active section heading when encountering title or section header
        if any(tag in label for tag in ("section_header", "title", "heading")):
            current_section = text[:240]
            blocks.append(
                ExtractedSectionBlock(
                    text=text,
                    page_number=page_no,
                    section_title=current_section,
                )
            )
        else:
            blocks.append(
                ExtractedSectionBlock(
                    text=text,
                    page_number=page_no,
                    section_title=current_section,
                )
            )

    # Fallback: if iterate_items yielded nothing, export full markdown
    if not blocks:
        full_md = dl_doc.export_to_markdown().strip()
        if full_md:
            blocks.append(ExtractedSectionBlock(text=full_md, page_number=1, section_title=None))
            page_count = max(page_count, 1)

    return blocks, page_count


def chunk_extracted_blocks(
    blocks: List[ExtractedSectionBlock],
    chunk_size: Optional[int] = None,
    chunk_overlap: Optional[int] = None,
) -> List[DocumentChunk]:
    """
    Merge and split extracted blocks into overlapping chunks while preserving page and section metadata.
    """
    settings = get_settings()
    max_chars = chunk_size or settings.CHUNK_SIZE
    overlap = chunk_overlap if chunk_overlap is not None else settings.CHUNK_OVERLAP

    chunks: List[DocumentChunk] = []
    buffer = ""
    buffer_page: Optional[int] = None
    buffer_section: Optional[str] = None
    chunk_idx = 0

    def flush_buffer(text_to_flush: str, page_no: Optional[int], section: Optional[str]):
        nonlocal chunk_idx
        cleaned = text_to_flush.strip()
        if not cleaned:
            return
        chunks.append(
            DocumentChunk(
                chunk_index=chunk_idx,
                text=cleaned,
                page_number=page_no,
                section_title=section,
                token_count=max(1, len(cleaned.split())),
            )
        )
        chunk_idx += 1

    for block in blocks:
        block_text = block.text.strip()
        if not block_text:
            continue

        # If a single block exceeds max_chars, flush existing buffer and split block cleanly
        if len(block_text) > max_chars:
            if buffer:
                flush_buffer(buffer, buffer_page, buffer_section)
                buffer = ""

            start = 0
            step = max(100, max_chars - overlap)
            while start < len(block_text):
                part = block_text[start : start + max_chars]
                flush_buffer(part, block.page_number, block.section_title)
                if start + max_chars >= len(block_text):
                    break
                start += step
            buffer_page = block.page_number
            buffer_section = block.section_title
            continue

        # If section changes noticeably or adding block overflows max_chars, flush current buffer
        section_changed = (
            buffer
            and block.section_title
            and buffer_section
            and block.section_title != buffer_section
            and len(buffer) >= max_chars // 3
        )
        if buffer and (len(buffer) + len(block_text) + 2 > max_chars or section_changed):
            flush_buffer(buffer, buffer_page, buffer_section)
            tail = buffer[-overlap:] if overlap > 0 and len(buffer) > overlap else ""
            buffer = f"{tail}\n\n{block_text}".strip() if tail else block_text
            buffer_page = block.page_number or buffer_page
            buffer_section = block.section_title or buffer_section
        else:
            if not buffer:
                buffer = block_text
                buffer_page = block.page_number
                buffer_section = block.section_title
            else:
                buffer = f"{buffer}\n\n{block_text}"
                if buffer_page is None:
                    buffer_page = block.page_number
                if block.section_title:
                    buffer_section = block.section_title

    if buffer:
        flush_buffer(buffer, buffer_page, buffer_section)

    return chunks
