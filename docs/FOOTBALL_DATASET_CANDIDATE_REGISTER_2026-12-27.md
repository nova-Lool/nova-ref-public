# Football dataset candidate register — 2026-12-27

Status: research screening only. No candidate below is approved for download, training, redistribution, or inclusion in NOVA REF.

## Screening rules

A dataset is admitted only after both the dataset license and the provenance/rights for the underlying image content are verified. A public CC BY 4.0 label is not proof that the uploader owns broadcast footage or has authority to sublicense it. No video/image assets are downloaded during this screening.

## Candidates found

| Candidate | Publicly stated scope | Declared license | Initial disposition |
|---|---|---|---|
| skaczylo/Football-Image-Dataset | 612 Full HD images; ball, player, referee; YOLO boxes | CC BY 4.0 | HOLD — source footage rights and match-disjoint split unverified |
| Miclass Workspace / Soccer Entity Detection | 238 images; ball, referee, goalkeeper A/B, player A/B | CC BY 4.0 | HOLD — source provenance and redistribution rights unverified; small dataset |
| Xloop Digital / football players detection model | 530 images; ball, referee, goalkeeper, soccer-player | CC BY 4.0 | HOLD — no dataset provenance statement; underlying image rights unverified |
| FIFA-labelled Roboflow dataset | 759 images; ball, player, referee, goalkeeper, goalpost, marker | CC BY 4.0 | HOLD — uploader identity/authority and source footage rights not established; do not infer FIFA endorsement |
| Roboflow / soccer detections (yssp) | 1,451 images; mixed labels including ball/player/referee/goalkeeper | CC BY 4.0 | HOLD — unclear class mapping/provenance and rights |
| Hugging Face / martinjolif/football-player-detection | 298 training rows; ball, goalkeeper, player, referee | CC BY 4.0 | HOLD — small dataset; source provenance and match grouping unverified |
| Zenodo SoccerNet_v3_H250 subset | 14,368/2,726/2,692 images; ball and person | Dataset page says open; source is SoccerNet-v3 subset | REJECT for this use pending separate rights review — SoccerNet source terms and broadcast rights need explicit clearance; also no referee-specific class |

## Important distinctions

- CC BY 4.0 allows commercial reuse of material that the licensor is authorized to license, subject to attribution and other conditions. It does not magically clear third-party broadcast, league, club, player, official, or privacy rights.
- A dataset page's "FIFA" name is not proof of FIFA ownership or endorsement.
- Dataset labels and metrics do not establish event-level or refereeing accuracy.
- SoccerNet-derived data is not treated as commercially cleared merely because a derivative subset is hosted openly elsewhere.
- Roboflow hosted inference APIs are not used. All future experiments must run locally/offline; no user match media is sent to any hosted service.

## Next gate

For each HOLD candidate, request written confirmation from the dataset publisher covering:
1. Original image/video source and rights holder.
2. Authority to license all underlying visual content for commercial ML training.
3. Permission to distribute trained weights and commercial app binaries derived from training.
4. Required attribution, notices, restrictions, and takedown procedure.
5. Match/source identifiers sufficient to create match-disjoint validation and test sets.

If no written rights evidence is available, reject the candidate. Do not scrape, bulk-download, or train from these candidate pages while on HOLD.

## Current result

No rights-cleared football dataset has been established by this screening. No data or model weights were downloaded. Training and Android integration remain blocked.
