import re
import time

from collections import defaultdict

import numpy as np

from rank_bm25 import BM25Okapi

from backend.app.embeddings import (
    generate_query_embedding
)

from backend.app.search_index import load_index


RRF_CONSTANT = 60
CANDIDATE_LIMIT = 50


def tokenize_code(text):

    identifiers = re.findall(
        r"[A-Za-z_][A-Za-z_0-9]*|\d+",
        text
    )

    tokens = []

    for identifier in identifiers:

        original = identifier.lower()

        tokens.append(original)

        # Split snake_case and camelCase identifiers.

        expanded = re.sub(
            r"([a-z0-9])([A-Z])",
            r"\1 \2",
            identifier
        )

        parts = re.split(
            r"[_\s]+",
            expanded
        )

        tokens.extend(
            part.lower()
            for part in parts
            if part and part.lower() != original
        )

    return tokens


def reciprocal_rank_fusion(rankings):

    scores = defaultdict(float)

    for ranking in rankings:

        for rank, index in enumerate(
            ranking,
            start=1
        ):

            scores[int(index)] += (
                1 / (RRF_CONSTANT + rank)
            )

    return dict(scores)


def semantic_ranking(vectors, query_vector):

    scores = vectors @ query_vector

    ranking = np.argsort(
        -scores,
        kind="stable"
    )[:CANDIDATE_LIMIT]

    return ranking.tolist(), scores


def keyword_ranking(chunks, query):

    corpus = [
        tokenize_code(
            chunk["path"] + " "
            + chunk["symbol_name"] + " "
            + chunk["content"]
        )
        for chunk in chunks
    ]

    query_tokens = list(
        dict.fromkeys(
            tokenize_code(query)
        )
    )

    if not query_tokens or not any(corpus):

        return [], np.zeros(len(chunks))

    bm25 = BM25Okapi(corpus)

    scores = bm25.get_scores(query_tokens)

    query_set = set(query_tokens)

    matching_indices = [
        index
        for index, tokens in enumerate(corpus)
        if query_set.intersection(tokens)
    ]

    ranking = sorted(
        matching_indices,
        key=lambda index: (
            -float(scores[index]),
            index
        )
    )[:CANDIDATE_LIMIT]

    return ranking, scores


def rank_chunks(
    chunks,
    vectors,
    query,
    mode="hybrid",
    top_k=10,
    query_vector=None
):

    if mode not in {
        "semantic",
        "keyword",
        "hybrid"
    }:

        raise ValueError("Invalid search mode.")

    if not query.strip():

        raise ValueError("Search query cannot be empty.")

    if not chunks:

        return []

    semantic_indices = []
    keyword_indices = []

    semantic_scores = None
    keyword_scores = None

    if mode in {"semantic", "hybrid"}:

        if query_vector is None:

            query_vector = generate_query_embedding(
                query
            )

        semantic_indices, semantic_scores = (
            semantic_ranking(
                vectors,
                query_vector
            )
        )

    if mode in {"keyword", "hybrid"}:

        keyword_indices, keyword_scores = (
            keyword_ranking(
                chunks,
                query
            )
        )

    semantic_ranks = {
        index: rank
        for rank, index in enumerate(
            semantic_indices, 1
        )
    }

    keyword_ranks = {
        index: rank
        for rank, index in enumerate(
            keyword_indices, 1
        )
    }

    fusion_scores = {}

    if mode == "semantic":

        final_ranking = semantic_indices

    elif mode == "keyword":

        final_ranking = keyword_indices

    else:

        fusion_scores = reciprocal_rank_fusion([
            semantic_indices,
            keyword_indices
        ])

        final_ranking = sorted(
            fusion_scores,
            key=lambda index: (
                -fusion_scores[index],
                index
            )
        )

    results = []

    for rank, index in enumerate(
        final_ranking[:top_k],
        start=1
    ):

        chunk = chunks[index]

        if mode == "semantic":

            score = float(
                semantic_scores[index]
            )

        elif mode == "keyword":

            score = float(
                keyword_scores[index]
            )

        else:

            score = fusion_scores[index]

        results.append({
            "rank": rank,
            "chunk_id": chunk["id"],
            "symbol_id": chunk["symbol_id"],
            "symbol_name": chunk["symbol_name"],
            "symbol_type": chunk["symbol_type"],
            "path": chunk["path"],
            "line_start": chunk["line_start"],
            "line_end": chunk["line_end"],
            "content": chunk["content"],
            "score": round(score, 6),

            "semantic_score": (
                round(
                    float(semantic_scores[index]),
                    6
                )
                if semantic_scores is not None
                else None
            ),

            "keyword_score": (
                round(
                    float(keyword_scores[index]),
                    6
                )
                if keyword_scores is not None
                else None
            ),

            "semantic_rank":
                semantic_ranks.get(index),

            "keyword_rank":
                keyword_ranks.get(index)
        })

    return results


def search_repository(
    repository_id,
    query,
    mode="hybrid",
    top_k=10
):

    start_time = time.perf_counter()

    metadata, chunks, vectors = load_index(
        repository_id
    )

    results = rank_chunks(
        chunks,
        vectors,
        query,
        mode,
        top_k
    )

    return {
        "repository_id": repository_id,
        "commit": metadata["commit"],
        "query": query,
        "mode": mode,
        "indexed_chunks": len(chunks),
        "total_results": len(results),
        "search_time_seconds": round(
            time.perf_counter() - start_time,
            4
        ),
        "results": results
    }
