# Diagram sources

Every diagram in the project is stored here as Mermaid code. GitHub renders `.mmd` files directly, and each one is also embedded in the document it belongs to.

| File | Diagram | Appears in |
|---|---|---|
| `00-use-case.mmd` | Use case diagram | Milestone 2 SRS, section 6.1 |
| `00-user-journey-import.mmd` | Statement import journey with AI confidence check | Milestone 2 SRS, section 6.2 |
| `01-container.mmd` | Container diagram | Final design, section 3 |
| `02-class.mmd` | Class diagram | Final design, section 4.1 |
| `03-state.mmd` | Transaction state diagram | Final design, section 4.3 |
| `04-sequence-import.mmd` | Sequence: import statements | Final design, section 5.1 |
| `05-sequence-manual-entry.mmd` | Sequence: add a manual transaction | Milestone 3 design, section 6.2 (unchanged) |
| `06-sequence-report.mmd` | Sequence: month report and breakdown | Final design, section 5.3 |
| `07-sequence-ai-fallback-override.mmd` | Sequence: low confidence fallback and override | Milestone 3 design, section 6.4 (still accurate; rules added, see final design 5.4) |
| `08-erd.mmd` | Entity relationship diagram | Final design, section 6 |
| `09-deployment.mmd` | Deployed system and CI/CD pipeline | Deployment guide |
| `10-ai-pipeline.mmd` | Categorization pipeline | AI feature document, section 1 |
| `11-sequence-signup.mmd` | Sequence: sign up and isolation | Final design, section 5.2 |

When a diagram changes, update the embedded copy in its document and the file here in the same commit.
