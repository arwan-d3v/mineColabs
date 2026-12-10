# COLLABS UI GUIDELINES
## Industrial Tactile Glass Design System

**Version:** 1.0  
**Status:** Active frontend standard  
**Application:** MineColabs – Mining FMS Collaboration Platform

This document serves as the authoritative frontend specification for MineColabs (`apps/web`).

### Core Tokens
- **Light Theme:** App `#F2F5F9`, Surface `#FFFFFF`, Secondary `#E9EEF4`, Primary Text `#172333`, Secondary Text `#66768A`, Accent `#2478D4`, Border `#DCE3EB`.
- **Dark Theme:** App `#111820`, Surface `#1B2632`, Secondary `#253342`, Primary Text `#F0F4F8`, Secondary Text `#A3B1C0`, Accent `#66AFFF`, Border `#344454`.
- **Typography:** `IBM Plex Sans` + `IBM Plex Mono`, `tabular-nums` for counters, measurements, timestamps, and operational KPIs.
- **Corner Radius:** `6px` small controls, `10px` standard cards, `14px` large panels, `16px` floating overlays (avoid excessive pill shapes).
- **Materials:**
  - *Skeuomorphism:* Tactile buttons, toggles, switches, active sidebar items.
  - *Claymorphism:* Dashboard stat cards, summary widgets, sidebar containers.
  - *Liquid Glass:* Sticky header bar, modal overlays, floating banners (with opaque fallbacks; never on dense data tables).

### Documented Alignments / Deviations (Rule 11.15)
- **Operational Status Mapping:** Existing backend Prisma `TicketStatus` enum currently uses `OPEN`, `IN_PROGRESS`, `PENDING_APPROVAL`, `APPROVED`, `CLOSED`. UI badges render `OPEN` with the label `Outstanding` (matching Section 6 terminology) while keeping API enum payloads 100% compatible until Phase 1B expands the backend status state machine (`Waiting for Parts`, `Waiting for Labor`, `Specialist Required`, `Escalated`, `Completed`, `Cancelled`).
