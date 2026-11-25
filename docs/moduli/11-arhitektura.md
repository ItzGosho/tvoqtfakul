# 11 · Архитектура: услуги и данни

Разпределено приложение: три услуги в отделни контейнери, които говорят по REST (JSON) зад един
HTTPS вход.

```mermaid
flowchart LR
    B[Браузър] -->|HTTPS| C[Caddy<br/>TLS, CSP, HSTS]
    C -->|/| W[web<br/>React SPA]
    C -->|/api| A[api<br/>акаунти, роли, профил, класове,<br/>админ, AI, препоръки,<br/>университети, градове]
    C -->|/bal| L[bal<br/>формули, бал, колони,<br/>направления на специалностите]
    A -->|REST| L
    A --> D[(PostgreSQL<br/>потребители, профили,<br/>класове, одит)]
    A -->|HTTPS, таван 10 €| X[Anthropic API]
    L --> F[(data/formulas, minimums,<br/>fit/programme_directions.csv)]
    A --> P[(data/places<br/>университети, градове,<br/>чужбина)]
    A --> G[(data/fit, dzi, calendar<br/>направления, учебни планове,<br/>ДЗИ, срокове)]
```

## Как минава една препоръка

```mermaid
sequenceDiagram
    participant U as Ученик
    participant W as web
    participant A as api
    participant L as bal
    U->>W: „Виж университетите“
    W->>A: POST /api/recommendations
    A->>A: профил: fit, оценки, предпочитания
    A->>L: GET /v1/programmes?direction=4.6,3.6
    L-->>A: специалности
    A->>L: POST /v1/evaluate-batch (по 50)
    L-->>A: бал и колона
    A->>A: групиране по университет + град, общежития, точки
    A-->>W: подредени университети
    W-->>U: карти
```

## Принципи

- **AI никога не смята бала.** Балът е детерминиран, от собствен парсер на формулите.
- **Данните са с източник.** Липсващото е `null`, не се досещаме.
- **Нова година или нов университет = нови данни**, без промяна в кода (формули, минимуми,
  `data/places/abroad.json`).
