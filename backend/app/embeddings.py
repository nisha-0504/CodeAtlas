from threading import Lock

import numpy as np


MODEL_NAME = "sentence-transformers/all-MiniLM-L6-v2"
EMBEDDING_DIMENSION = 384

_model = None
_model_lock = Lock()
_inference_lock = Lock()


def get_embedding_model():

    global _model

    with _model_lock:

        if _model is None:

            from sentence_transformers import SentenceTransformer

            print("Loading CodeAtlas embedding model...")

            _model = SentenceTransformer(
                MODEL_NAME,
                device="cpu",
                trust_remote_code=False
            )

            _model.max_seq_length = 256

            print("Embedding model loaded successfully.")

    return _model


def generate_embeddings(texts):

    if not texts:

        return np.empty(
            (0, EMBEDDING_DIMENSION),
            dtype=np.float32
        )

    model = get_embedding_model()

    with _inference_lock:

        embeddings = model.encode(
            texts,
            batch_size=16,
            convert_to_numpy=True,
            normalize_embeddings=True,
            show_progress_bar=False
        )

    return np.asarray(
        embeddings,
        dtype=np.float32
    )


def generate_query_embedding(query):

    if not query.strip():

        raise ValueError(
            "Search query cannot be empty."
        )

    return generate_embeddings([query])[0]
