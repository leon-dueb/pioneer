# Tactile

Small physical responses that make Pioneer feel like an instrument rather than a web page. Each is under 400ms, moves one thing, and confirms what just happened.

| Interaction               | Response                                                                    |
| ------------------------- | --------------------------------------------------------------------------- |
| Press any button          | Sinks 1px, scales to 98 %, 60ms (built into `pn-btn`).                      |
| Tick a checkbox           | Box pops 8 %, the tick draws itself in 180ms.                               |
| Copy an IBAN or reference | Characters flip like a departure board to "Kopiert" and back.               |
| Delete a row              | The row drops toward the bin; the sidebar bin gulps and its count rolls up. |
| Leave an amount field     | The value snaps into Swiss format (`12’480.50`) with a 4 % bump.            |
| Match payment to invoice  | The two slide together and click into place.                                |

All of them turn into plain instant changes under `prefers-reduced-motion`.
