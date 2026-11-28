# Удобства на университетите

Кандидатът иска да знае какво е да учиш там: общежитие, може ли да работи и учи, такси, стипендии, обмен,
стажове, студентски живот, достъпност, и как да се свърже с университета. **Само факти с източник.** Без оценки
„добър/лош“ и без класации.

Съществуващи данни (не дублирай, допълни): `data/places/universities.json` (общежития, форми на обучение),
`data/places/cities.json`.

## Правило за истината

- Всяко поле има `sourceUrl`, който си отворил и прочел (официалният сайт на университета, правилници,
  заповеди, решения на МС). Ако не намериш: `null` + бележка в `gaps`. Нищо не измисляй.
- Суми в евро, ако източникът е в евро; ако е в лева, запиши `currency: "BGN"` и сумата както е в източника.
- Учебна година: за 2026/2027, ако е публикувано; иначе последната публикувана и я посочи в `year`.

## Формат: един JSON файл на университет: `data/places/amenities/<CODE>.json`

```json
{
  "code": "SU",
  "checkedAt": "2026-11-27",
  "contacts": { "admissionsEmail": "…", "admissionsPhone": "…", "admissionsUrl": "…", "sourceUrl": "…" },
  "dormPrices": { "min": 0, "max": 0, "currency": "BGN", "per": "месец", "year": "2026/2027", "note": "…", "sourceUrl": "…" },
  "workAndStudy": {
    "forms": ["редовна", "задочна"],
    "individualPlan": { "available": true, "summary": "кой може и как (напр. работещи студенти)", "sourceUrl": "…" },
    "note": "…"
  },
  "fees": {
    "summary": "как се определят таксите (решение на МС за държавна поръчка; платено обучение – решение на АС)",
    "byDirection": [{ "directionCode": "3.6", "stateFundedPerYear": 0, "paidPerYear": 0, "currency": "EUR", "year": "2026/2027", "sourceUrl": "…" }],
    "sourceUrl": "…"
  },
  "scholarships": { "summary": "видове (за успех, социални), приблизителен размер, как се кандидатства", "sourceUrl": "…" },
  "erasmus": { "available": true, "summary": "напр. брой партньори/държави, ако е посочен", "sourceUrl": "…" },
  "careerCenter": { "available": true, "summary": "стажове, панаири на кариерата", "url": "…", "sourceUrl": "…" },
  "studentLife": { "sport": "…", "clubs": "…", "canteen": "…", "sourceUrl": "…" },
  "accessibility": { "summary": "център/отдел за студенти с увреждания, достъпни сгради", "sourceUrl": "…" },
  "gaps": ["…"]
}
```

`fees.byDirection`: поне направленията, в които университетът има специалности при нас
(`data/fit/programme_directions.csv` + `data/fit/programmes.csv`, колона `uni`).
