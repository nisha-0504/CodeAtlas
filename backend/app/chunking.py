import hashlib

from bisect import bisect_right
from itertools import accumulate


CHUNK_TOKENS = 180
OVERLAP_TOKENS = 24
METADATA_TOKENS = 48


def create_regions(source, analysis):

    lines = source.splitlines(keepends=True)

    if not lines:
        return []

    total_lines = len(lines)

    symbols = (
        analysis.get("classes", [])
        + analysis.get("functions", [])
    )

    boundaries = {1, total_lines + 1}

    for symbol in symbols:

        boundaries.add(symbol["line_start"])
        boundaries.add(symbol["line_end"] + 1)

    boundaries = sorted(
        point for point in boundaries
        if 1 <= point <= total_lines + 1
    )

    offsets = [0] + list(
        accumulate(len(line) for line in lines)
    )

    regions = []

    for start, stop in zip(
        boundaries,
        boundaries[1:]
    ):

        candidates = [
            symbol for symbol in symbols
            if (
                symbol["line_start"] <= start
                and symbol["line_end"] >= stop - 1
            )
        ]

        owner = min(
            candidates,
            key=lambda symbol: (
                symbol["line_end"]
                - symbol["line_start"]
            ),
            default=None
        )

        text = source[
            offsets[start - 1]:offsets[stop - 1]
        ]

        if not text.strip():
            continue

        regions.append({
            "text": text,
            "line_start": start,
            "line_end": stop - 1,
            "offset_start": offsets[start - 1],
            "symbol": owner
        })

    return regions


def build_code_chunks(
    source,
    path,
    analysis,
    tokenizer
):

    chunks = []

    regions = create_regions(
        source,
        analysis
    )

    line_offsets = [0] + list(
        accumulate(
            len(line)
            for line in source.splitlines(
                keepends=True
            )
        )
    )

    for region in regions:

        symbol = region["symbol"]

        symbol_name = (
            symbol["qualified_name"]
            if symbol
            else "module"
        )

        symbol_id = (
            symbol["id"]
            if symbol
            else None
        )

        symbol_type = (
            symbol.get("kind", "class")
            if symbol
            else "module"
        )

        metadata = (
            f"File: {path}\n"
            f"Symbol: {symbol_name}\n"
            f"Type: {symbol_type}\n"
        )

        metadata_ids = tokenizer.encode(
            metadata,
            add_special_tokens=False,
            truncation=False
        )[:METADATA_TOKENS]

        prefix = tokenizer.decode(
            metadata_ids,
            skip_special_tokens=True
        )

        text = region["text"]

        encoded = tokenizer(
            text,
            add_special_tokens=False,
            return_offsets_mapping=True,
            truncation=False,
            verbose=False
        )

        token_offsets = encoded["offset_mapping"]

        if not token_offsets:
            continue

        position = 0

        while position < len(token_offsets):

            end = min(
                position + CHUNK_TOKENS,
                len(token_offsets)
            )

            char_start = (
                0
                if position == 0
                else token_offsets[position][0]
            )

            char_end = (
                len(text)
                if end == len(token_offsets)
                else token_offsets[end - 1][1]
            )

            snippet = text[char_start:char_end]

            absolute_start = (
                region["offset_start"]
                + char_start
            )

            absolute_end = (
                region["offset_start"]
                + char_end
            )

            line_start = bisect_right(
                line_offsets,
                absolute_start
            )

            line_end = bisect_right(
                line_offsets,
                max(
                    absolute_start,
                    absolute_end - 1
                )
            )

            identifier = (
                f"{path}:{absolute_start}:"
                f"{absolute_end}"
            )

            chunk_id = hashlib.sha256(
                identifier.encode("utf-8")
            ).hexdigest()[:24]

            chunks.append({

                "id": chunk_id,

                "path": path,

                "symbol_id": symbol_id,

                "symbol_name": symbol_name,

                "symbol_type": symbol_type,

                "line_start": line_start,

                "line_end": line_end,

                "content": snippet,

                "embedding_text": (
                    prefix + "\n" + snippet
                ),

                "token_count": end - position
            })

            if end == len(token_offsets):
                break

            position = end - OVERLAP_TOKENS

    return chunks
