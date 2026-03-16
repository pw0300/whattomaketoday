# RAG Optimization Notes

## Papers Reviewed
- Self-RAG: [Learning to Retrieve, Generate, and Critique through Self-Reflection](https://arxiv.org/abs/2310.11511)
- CRAG: [Corrective Retrieval Augmented Generation](https://arxiv.org/abs/2401.15884)
- RAGChecker: [A Fine-grained Framework for Diagnosing Retrieval-Augmented Generation](https://arxiv.org/abs/2408.08067)
- BRIGHT: [A Realistic and Challenging Benchmark for Reasoning-Intensive Retrieval](https://arxiv.org/abs/2407.12883)
- RAPTOR: [Recursive Abstractive Processing for Tree-Organized Retrieval](https://arxiv.org/abs/2401.18059)

## Practical Adoption In This Repo
This repo does not implement those papers literally. The current recommendation stack uses the parts that are pragmatic for a meal-planning product.

- Self-RAG / CRAG influence:
  - Weak retrieval should not be trusted by default.
  - The system should widen the query once when top-k looks weak or narrow.
  - If retrieval is still weak, the app should fall back to high-quality local candidates instead of forcing a bad cloud answer.
  - Current implementation mapping: [pineconeService.ts](/D:/Project/whattomaketoday-1/services/pineconeService.ts)

- RAGChecker influence:
  - Evaluate retrieval separately from ranking usefulness.
  - Persist diagnostics so recommendation quality can be debugged after the fact.
  - Current implementation mapping: [recommendationTraceService.ts](/D:/Project/whattomaketoday-1/services/recommendationTraceService.ts), [evals/recommendation-quality.test.ts](/D:/Project/whattomaketoday-1/evals/recommendation-quality.test.ts)

- BRIGHT influence:
  - Test compound constraints, distractors, and realistic user profiles instead of only happy-path prompts.
  - Current implementation mapping: [evals/recommendation-quality.test.ts](/D:/Project/whattomaketoday-1/evals/recommendation-quality.test.ts)

- RAPTOR influence:
  - Use lightweight facet-aware retrieval over cuisine, meal type, diet, and health context.
  - Do not introduce a full hierarchical retriever in this pass.
  - Current implementation mapping: [pineconeService.ts](/D:/Project/whattomaketoday-1/services/pineconeService.ts), [recommendationService.ts](/D:/Project/whattomaketoday-1/services/recommendationService.ts)

## What Changed
- Query expansion is now a fixed ladder instead of loose ad hoc expansion.
- Retrieval confidence is assessed before trusting Pinecone results.
- Recommendation traces persist retrieval score, query variant, namespace, filters, rerank movement, and reason tags.
- Offline evals now check safety, meal-slot fit, pantry usage, and duplicate suppression.

## Next Work
- Add live score-distribution snapshots from Pinecone runs into the eval artifacts.
- Add a recommendation latency eval that compares local-only vs local-plus-Pinecone merge.
- Add calibration thresholds from real production traces once enough recommendation runs are stored.
