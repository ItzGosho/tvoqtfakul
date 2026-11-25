# data/places — университети, градове, общежития, чужбина

| Файл | Какво е |
|---|---|
| `universities.json` | 8-те български университета: сайт, кандидатстудентска страница, общежития, работа и учене. Подробности и пропуски: `universities.md` |
| `cities.json` | София, Пловдив, Варна: разходи, работа за студенти, какво има да правиш. Подробности: `cities.md` |
| `abroad.json` | университети извън България (засега празен) |

Правило: всеки факт има `sourceUrl`/`sourceUrls`; липсващото е `null`, не се досещаме.

## Как се добавя университет извън България

Чуждестранните университети нямат формула за бал, затова всяка специалност носи изискванията си за прием
в същия формат, който API-то връща и за българските (`AdmissionInfo` в `services/api/src/lib/admission.ts`).
Интерфейсът показва и двата случая с един и същ екран „Какво ти трябва за прием“.

```json
[
  {
    "code": "NL-TUD",
    "name": "…",
    "country": "NL",
    "city": "delft",
    "website": "https://…",
    "admissionsUrl": "https://…",
    "dorms": { "available": true, "summary": "…", "sourceUrls": ["https://…"] },
    "workStudy": { "forms": ["редовна"], "summary": "…", "sourceUrls": ["https://…"] },
    "checkedAt": "2026-12-01",
    "programmes": [
      {
        "id": "nl-tud-computer-science",
        "name": "Computer Science and Engineering",
        "directionCode": "4.6",
        "language": "английски",
        "durationYears": 3,
        "admission": {
          "country": "NL",
          "system": "other",
          "summary": "…",
          "requirements": [
            { "kind": "language", "title": "IELTS Academic ≥ 6.5", "detail": "…" },
            { "kind": "diploma", "title": "Диплома за средно образование с математика", "detail": "…" },
            { "kind": "document", "title": "Мотивационно писмо" }
          ],
          "formula": null,
          "steps": [{ "title": "Кандидатстване в Studielink", "start": null, "end": "2027-01-15", "url": "https://…" }],
          "tuition": { "amount": 2600, "currency": "EUR", "period": "година", "sourceUrl": "https://…" },
          "sourceUrl": "https://…"
        }
      }
    ]
  }
]
```

Градът (`"city"`) трябва да съществува в `cities.json` със същото `id`.
`requirements[].kind`: `dzi`, `exam`, `diploma`, `choice`, `language`, `document`, `interview`, `portfolio`, `other`.
