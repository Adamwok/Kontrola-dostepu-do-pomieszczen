# Kontrola dostępu do pomieszczeń

System webowy realizowany w architekturze kontenerowej (Docker / Docker Compose). Obsługuje zarządzanie pomieszczeniami, użytkownikami i kartami RFID, symulację weryfikacji dostępu oraz przeglądanie historii zdarzeń wejść.

## Skład zespołu

* **Adam Wojtkowiak**
* **Maksymilian Stieler**

---

## Architektura

Projekt składa się z trzech odizolowanych kontenerów zarządzanych przez [docker-compose.yml](docker-compose.yml) (nazwa projektu: `kontrola-dostepu`), komunikujących się w wewnętrznej sieci Docker Compose przy użyciu HTTP i JSON:

* **Frontend (`frontend/Dockerfile`, obraz bazowy `nginx:alpine`)** - własny obraz zawierający pliki statyczne aplikacji (`index.html`, `style.css`, `app.js`) bez bind mounta oraz konfigurację Nginx (`frontend/nginx.conf`). Działa jako reverse proxy, przekierowując zapytania z prefiksem `/api/` do kontenera backendu (`http://backend:8080/`). Jest to **jedyny kontener publikujący port na hoście (`8080:80`)**.
* **Backend (`backend/Dockerfile`, obraz bazowy `python:3.15-slim`)** - aplikacja REST API oparta na `FastAPI`, `uvicorn` i `psycopg` (v3), uruchamiana jako nieuprzywilejowany użytkownik `app`. Waliduje dane wejściowe (Pydantic), realizuje logikę kontroli dostępu oraz zapisuje zdarzenia w bazie danych. Port backendu (`8080`) jest dostępny wyłącznie w sieci wewnętrznej Compose.
* **Baza danych (oficjalny obraz `postgres:17-alpine`)** - relacyjna baza PostgreSQL przechowująca dane na trwałym, nazwanym wolumenie `pgdata` oraz inicjalizowana skryptem `db/init.sql`. **Port bazy danych nie jest publikowany na hoście** - dostęp możliwy jest wyłącznie dla backendu przez wewnętrzną sieć Compose (`db:5432`).

### Healthcheck i kolejność uruchamiania

Kolejność startu kontenerów jest sterowana przez `depends_on` z warunkiem `condition: service_healthy`:

1. **`db`** - `healthcheck` wykonuje `pg_isready -U ${POSTGRES_USER} -d ${POSTGRES_DB}` co 2 s.
2. **`backend`** - uruchamia się po przejściu `db` w stan `healthy`; jego własny `healthcheck` odpytuje `http://localhost:8080/health` co 5 s.
3. **`frontend`** - uruchamia się po przejściu `backend` w stan `healthy`.

---

## Struktura projektu

```text
.
├── backend/
│   ├── Dockerfile              # Obraz kontenera backendu (python:3.15-slim)
│   ├── requirements.txt        # Zależności Python (FastAPI, uvicorn, psycopg, pytest, httpx2)
│   ├── src/
│   │   ├── main.py             # Definicja aplikacji FastAPI i wszystkich endpointów REST API
│   │   ├── db.py               # Połączenie z PostgreSQL (DATABASE_URL, dict_row)
│   │   ├── room.py             # Modele Pydantic dla pomieszczeń (CreateRoom, UpdateRoom)
│   │   ├── user.py             # Modele Pydantic dla użytkowników (CreateUser, UpdateUser)
│   │   └── accesscheck.py      # Model Pydantic weryfikacji dostępu (AccessCheckRequest)
│   └── tests/
│       └── test_api.py         # Testy integracyjne API (pytest + FastAPI TestClient)
├── db/
│   └── init.sql                # Skrypt inicjalizujący schemat (3 tabele) i dane startowe
├── frontend/
│   ├── Dockerfile              # Własny obraz Nginx z aplikacją webową
│   ├── nginx.conf              # Konfiguracja serwera statycznego i reverse proxy /api/ -> backend:8080
│   └── src/
│       ├── index.html          # Struktura 2 widoków (Symulator drzwi, Panel administracyjny) i modali
│       ├── style.css           # Style interfejsu i animacji drzwi/czytnika RFID
│       └── app.js              # Logika frontendu (komunikacja wyłącznie z /api)
├── notatki/
│   └── Notatka_projektowa.md   # Dziennik postępów po kolejnych zajęciach
├── docker-compose.yml          # Orkiestracja kontenerów, wolumenu i healthchecków
├── .env.example                # Szablon zmiennych środowiskowych
└── README.md                   # Dokumentacja projektu
```

---

## Baza danych i schemat relacji

Baza danych inicjalizowana jest automatycznie przy pierwszym uruchomieniu czystego wolumenu `pgdata` za pomocą skryptu [db/init.sql](db/init.sql) montowanego w trybie tylko do odczytu (`/docker-entrypoint-initdb.d/init.sql:ro`).

### Tabele i powiązania

* **`rooms`** - pomieszczenia chronione dostępem (`id` PK, unikalny `code`, `name`, `min_access_level`, `is_active`).
* **`users`** - użytkownicy i przypisane im karty RFID (`id` PK, `first_name`, `last_name`, unikalny `card_id`, `access_level`, `is_active`).
* **`access_logs`** - historia prób wejścia (`id` PK, `card_id`, `user_id` FK, `room_id` FK, `granted`, `reason`, `created_at` `TIMESTAMPTZ`):
  * `room_id REFERENCES rooms(id) ON DELETE CASCADE` - usunięcie pomieszczenia usuwa powiązane z nim wpisy w logach.
  * `user_id REFERENCES users(id) ON DELETE SET NULL` - usunięcie użytkownika zachowuje historyczne wpisy w `access_logs` (ustawiając `user_id` na `NULL`, przy zachowaniu numeru `card_id`).

### Dane startowe

Skrypt `db/init.sql` (z klauzulą `ON CONFLICT DO NOTHING`) zasila bazę danymi demonstracyjnymi:

* **5 pomieszczeń:** `BIURO-01` (poziom 1), `LAB-01` (poziom 2), `LAB-02` (poziom 2), `ARCH-01` (poziom 4), `SERW-01` (poziom 5).
* **6 użytkowników:** `CARD-001`-`CARD-005` (aktywne karty o poziomach 1-5) oraz `CARD-006` (karta nieaktywna, `is_active = FALSE`, do testowania odmowy dostępu).

---

## Widoki aplikacji (Frontend)

Interfejs webowy składa się z **dwóch głównych widoków** przełączanych w górnym pasku nawigacji oraz wspólnego nagłówka ze wskaźnikiem statusu połączenia (`GET /api/health`, odświeżanego co 5 s). Frontend komunikuje się **wyłącznie** z API backendu poprzez prefiks `/api`:

1. **Symulator drzwi (`Symulator drzwi`)**
   * Wybór pomieszczenia z wyświetleniem jego wymaganego poziomu dostępu oraz statusu (`AKTYWNE` / `ZABLOKOWANE`).
   * Interaktywna karta RFID z możliwością wyboru użytkownika/karty oraz podglądem jej poziomu i statusu.
   * Czytnik RFID z przyciskiem „Przyłóż kartę” wysyłającym `POST /api/access`, animacją otwierania drzwi przy przyznaniu dostępu i komunikatem statusu (`PRZYZNANO` / `ODMOWA` / `BŁĄD`), który po 3 sekundach wraca do stanu `GOTOWY`.
   * Tabela 8 ostatnich zdarzeń dla aktualnie wybranego pomieszczenia (`GET /api/access/logs?limit=8&room_code=...`).
2. **Panel administracyjny (`Panel administracyjny`)**
   * **Pomieszczenia:** dodawanie nowych pomieszczeń (`POST /api/rooms`), edycja w oknie modalnym (`PUT /api/rooms/{id}`) oraz usuwanie (`DELETE /api/rooms/{id}`).
   * **Użytkownicy i karty:** dodawanie użytkowników (`POST /api/users`), edycja w oknie modalnym (`PUT /api/users/{id}`), szybkie przełączanie aktywności karty (`PATCH /api/users/{id}/toggle`) oraz obsługa usuwania użytkownika (`DELETE /api/users/{id}`).
   * **Pełna historia logów:** podgląd do 50 ostatnich zdarzeń (`GET /api/access/logs?limit=50`) z filtrowaniem po kodzie pomieszczenia.

---

## Instrukcja uruchomienia

### 1. Wymagania wstępne

* Zainstalowany **Docker** oraz **Docker Compose**.

### 2. Konfiguracja zmiennych środowiskowych

Hasła i dane dostępowe przechowywane są w zmiennych środowiskowych w pliku `.env` (wykluczonym z repozytorium przez `.gitignore`). Skopiuj plik `.env.example` do `.env` w głównym katalogu projektu i uzupełnij wartości (unikaj znaków specjalnych URI takich jak `@`, `:`, `/` w `POSTGRES_PASSWORD`):

```bash
cp .env.example .env
```

Przykładowa zawartość `.env`:

```env
POSTGRES_USER=admin
POSTGRES_PASSWORD=tajne_haslo
POSTGRES_DB=kontrola_dostepu
```

| Zmienna | Gdzie zdefiniowana | Opis |
| :--- | :--- | :--- |
| `POSTGRES_USER` | `.env` | Nazwa użytkownika bazy PostgreSQL (wymagana przez `docker-compose.yml`). |
| `POSTGRES_PASSWORD` | `.env` | Hasło użytkownika bazy PostgreSQL (wymagane przez `docker-compose.yml`). |
| `POSTGRES_DB` | `.env` | Nazwa bazy danych PostgreSQL (wymagana przez `docker-compose.yml`). |
| `DATABASE_URL` | `docker-compose.yml` | Adres połączenia składany dla kontenera `backend` z powyższych zmiennych (`postgresql://...@db:5432/...`). |

### 3. Budowanie i uruchomienie kontenerów

```bash
docker compose up --build -d
```

### 4. Weryfikacja działania i testy

* **Aplikacja webowa (Frontend):** `http://localhost:8080`
* **Endpoint statusu (przez proxy):** `http://localhost:8080/api/health`
* **Interaktywna dokumentacja OpenAPI (Swagger UI):** `http://localhost:8080/api/docs`
* **Testy automatyczne API (`pytest`):**

```bash
docker compose exec backend pytest -v
```

Zestaw testów w `backend/tests/test_api.py` weryfikuje m.in. `/health`, pełny CRUD dla pomieszczeń i użytkowników, obsługę kodów `404` / `409` / `422`, odrzucanie samych białych znaków, scenariusze weryfikacji dostępu (`POST /access`), odczyt logów oraz zachowanie historii zdarzeń po usunięciu użytkownika (`ON DELETE SET NULL`). Po każdym teście fixture `cleanup_test_data` usuwa rekordy testowe z prefiksem `TEST-`.

### 5. Zatrzymanie kontenerów

Zatrzymanie z zachowaniem danych na wolumenie `pgdata`:

```bash
docker compose down
```

Zatrzymanie wraz z usunięciem wolumenu bazy (czysta inicjalizacja z `db/init.sql` przy kolejnym starcie):

```bash
docker compose down -v
```

---

## Format wymiany danych (JSON)

Komunikacja z API odbywa się w formacie **JSON** (UTF-8). Zapytania kierowane przez kontener frontendu (port `8080`) wymagają prefiksu `/api` (np. `http://localhost:8080/api/rooms`). Żądania `POST` i `PUT` wymagają nagłówka:

```http
Content-Type: application/json
```

### Ogólne zasady normalizacji i błędów

* **Normalizacja tekstu:** białe znaki na początku i końcu są usuwane przed walidacją (`str_strip_whitespace=True`), dzięki czemu ciągi złożone z samych spacji są odrzucane. Identyfikatory `rooms.code` oraz `users.card_id` są konwertowane na wielkie litery (np. `" test-01 "` -> `"TEST-01"`).
* **Kody błędów HTTP:**
  * `404 Not Found` - zasób (pokój lub użytkownik) nie istnieje.
  * `409 Conflict` - naruszenie unikalności (`rooms.code` lub `users.card_id` już istnieje).
  * `422 Unprocessable Entity` - błąd walidacji danych wejściowych Pydantic (np. zbyt krótkie/puste pola lub poziom spoza zakresu `1-5`).
  * `503 Service Unavailable` - brak połączenia backendu z bazą danych (`/health`).

Przykładowa odpowiedź błędu (`404` / `409` / `503`):

```json
{
  "detail": "Pokój nie istnieje"
}
```

Przykładowa odpowiedź błędu walidacji (`422 Unprocessable Entity`):

```json
{
  "detail": [
    {
      "type": "less_than_equal",
      "loc": ["body", "min_access_level"],
      "msg": "Input should be less than or equal to 5",
      "input": 99
    }
  ]
}
```

---

### 1. Status systemu (`/health`)

#### `GET /api/health` - sprawdzenie dostępności API i bazy danych

**Odpowiedź (`200 OK`):**

```json
{
  "status": "success",
  "backend": "online",
  "database": "connected"
}
```

**Odpowiedź (`503 Service Unavailable`):**

```json
{
  "detail": "Database disconnected"
}
```

---

### 2. Pomieszczenia (`/rooms`)

| Pole | Typ | Wymagane (`POST`) | Opis |
| :--- | :--- | :---: | :--- |
| `id` | `integer` | Nie (tylko odpowiedź) | Unikalny identyfikator pokoju. |
| `code` | `string` (2-32) | Tak | Unikalny kod pokoju (`trim` + wielkie litery). |
| `name` | `string` (2-100) | Tak | Nazwa pokoju (`trim`). |
| `min_access_level` | `integer` (1-5) | Nie (domyślnie `1`) | Minimalny poziom dostępu wymagany do wejścia. |
| `is_active` | `boolean` | Nie (domyślnie `true`) | Status aktywności pokoju. |

* **`GET /api/rooms`** (`200 OK`) - lista wszystkich pomieszczeń posortowana po `min_access_level`.
* **`GET /api/rooms/{room_id}`** (`200 OK` / `404 Not Found`) - szczegóły pojedynczego pomieszczenia.
* **`POST /api/rooms`** (`201 Created` / `409 Conflict` / `422 Unprocessable Entity`) - utworzenie pomieszczenia.
* **`PUT /api/rooms/{room_id}`** (`200 OK` / `404 Not Found` / `422 Unprocessable Entity`) - aktualizacja pól `name`, `min_access_level`, `is_active`.
* **`DELETE /api/rooms/{room_id}`** (`200 OK` / `404 Not Found`) - usunięcie pomieszczenia wraz z powiązanymi logami (`ON DELETE CASCADE`).

Przykładowe żądanie `POST /api/rooms`:

```json
{
  "code": " test-01 ",
  "name": " Pokój testowy ",
  "min_access_level": 3,
  "is_active": true
}
```

Przykładowa odpowiedź (`201 Created` / `GET /api/rooms/{room_id}`):

```json
{
  "id": 1,
  "code": "TEST-01",
  "name": "Pokój testowy",
  "min_access_level": 3,
  "is_active": true
}
```

Przykładowe żądanie `PUT /api/rooms/{room_id}`:

```json
{
  "name": "Pokój zaktualizowany",
  "min_access_level": 4,
  "is_active": false
}
```

Przykładowa odpowiedź `DELETE /api/rooms/{room_id}` (`200 OK`):

```json
{
  "status": "success",
  "message": "Pokój został usunięty"
}
```

---

### 3. Użytkownicy (`/users`)

| Pole | Typ | Wymagane (`POST`) | Opis |
| :--- | :--- | :---: | :--- |
| `id` | `integer` | Nie (tylko odpowiedź) | Unikalny identyfikator użytkownika. |
| `first_name` | `string` (2-50) | Tak | Imię użytkownika (`trim`). |
| `last_name` | `string` (2-50) | Tak | Nazwisko użytkownika (`trim`). |
| `card_id` | `string` (4-64) | Tak | Unikalny numer karty (`trim` + wielkie litery). |
| `access_level` | `integer` (1-5) | Nie (domyślnie `1`) | Poziom uprawnień użytkownika. |
| `is_active` | `boolean` | Nie (domyślnie `true`) | Status aktywności karty. |

* **`GET /api/users`** (`200 OK`) - lista wszystkich użytkowników posortowana po `id`.
* **`POST /api/users`** (`201 Created` / `409 Conflict` / `422 Unprocessable Entity`) - dodanie użytkownika.
* **`PUT /api/users/{user_id}`** (`200 OK` / `404 Not Found` / `422 Unprocessable Entity`) - aktualizacja pól `first_name`, `last_name`, `access_level`, `is_active`.
* **`PATCH /api/users/{user_id}/toggle`** (`200 OK` / `404 Not Found`) - odwrócenie flagi `is_active`.
* **`DELETE /api/users/{user_id}`** (`200 OK` / `404 Not Found`) - usunięcie użytkownika z zachowaniem historii w `access_logs` (`user_id` ustawiane na `NULL`).

Przykładowe żądanie `POST /api/users`:

```json
{
  "first_name": "Jan",
  "last_name": "Testowy",
  "card_id": " card-101 ",
  "access_level": 3,
  "is_active": true
}
```

Przykładowa odpowiedź (`201 Created`):

```json
{
  "id": 7,
  "first_name": "Jan",
  "last_name": "Testowy",
  "card_id": "CARD-101",
  "access_level": 3,
  "is_active": true
}
```

Przykładowe żądanie `PUT /api/users/{user_id}`:

```json
{
  "first_name": "Jan",
  "last_name": "Nowak",
  "access_level": 4,
  "is_active": true
}
```

Przykładowa odpowiedź `DELETE /api/users/{user_id}` (`200 OK`):

```json
{
  "status": "success",
  "message": "Użytkownik został usunięty"
}
```

---

### 4. Weryfikacja dostępu i logi (`/access`)

#### `POST /api/access` - sprawdzenie uprawnień wejścia

**Żądanie:**

```json
{
  "card_id": "CARD-005",
  "room_code": "SERW-01"
}
```

**Odpowiedź - dostęp przyznany (`200 OK`):**

```json
{
  "status": "success",
  "granted": true,
  "message": "Dostęp przyznany",
  "room": "SERW-01",
  "user": "Piotr Lewandowski",
  "log_id": 1
}
```

**Odpowiedź - dostęp odrzucony (`200 OK`):**

```json
{
  "status": "denied",
  "granted": false,
  "message": "Karta nie istnieje",
  "room": "SERW-01",
  "user": null,
  "log_id": 2
}
```

Możliwe komunikaty odmowy (`message`): `"Karta nie istnieje"`, `"Pokój jest zablokowany"`, `"Karta jest nieaktywna"`, `"Brak dostępu do tego pokoju"`.

**Nieistniejące pomieszczenie (`404 Not Found`):** zwracane, gdy `room_code` nie istnieje w tabeli `rooms`. Każda próba dla istniejącego pokoju jest zapisywana w `access_logs`.

#### `GET /api/access/logs` - pobranie historii zdarzeń

| Parametr | Typ | Domyślnie | Opis |
| :--- | :--- | :---: | :--- |
| `room_code` | `string` | brak | Opcjonalny filtr po kodzie pomieszczenia. |
| `limit` | `integer` (1-200) | `20` | Maksymalna liczba zwracanych wpisów. |

**Przykładowe wywołanie:**

```http
GET /api/access/logs?room_code=SERW-01&limit=10
```

**Przykładowa odpowiedź (`200 OK`):**

```json
[
  {
    "id": 1,
    "card_id": "CARD-005",
    "first_name": "Piotr",
    "last_name": "Lewandowski",
    "room_code": "SERW-01",
    "granted": true,
    "reason": "Dostęp przyznany",
    "created_at": "2026-12-09T21:15:00.123456+00:00"
  }
]
```

*(W przypadku nieistniejącej karty lub usuniętego użytkownika pola `first_name` oraz `last_name` przyjmują wartość `null`.)*

---

## Wykorzystanie AI (Polityka AI)

Zgodnie z wymogiem przejrzystości narzędzia AI były wykorzystywane wspomagająco na wybranych etapach prac. Każdy fragment kodu wygenerowany lub zmodyfikowany z pomocą AI jest dodatkowo jawnie oznaczony w komentarzach w kodzie oraz/lub w opisach commitów:

| Obszar / plik | Co zostało wygenerowane lub wspomagane | Cel użycia |
| :--- | :--- | :--- |
| Szkielet kontenerów (`docker-compose.yml`, `Dockerfile`) | Weryfikacja wstępnego szkieletu 3 kontenerów i ich konfiguracji. | Sprawdzenie poprawności sieciowania, healthchecków i budowy obrazów względem materiałów wykładowych. |
| Backend (`backend/src/main.py`) | Kody statusu HTTP i komunikaty `detail` (`404`, `409`, `503`), logowanie wyjątków DB w `/health` oraz endpoint `DELETE /users/{user_id}`. | Ujednolicenie obsługi błędów REST API, ułatwienie diagnostyki połączenia z bazą oraz demonstracja relacji `ON DELETE SET NULL`. |
| Frontend (`frontend/src/app.js`) | Schemat organizacji funkcji, `api()` (w tym parsowanie błędów walidacji `422`), `escapeHtml()`, `updateRoomPlaqueMeta()`, użycie `.map()` przy renderowaniu tabel/list, formatowanie daty `toLocaleString()`, reset czytnika RFID w bloku `finally`, obsługa wyjątków `try/catch` oraz usuwanie użytkownika i odświeżanie logów w `setupAdmin()`. | Bezpieczne renderowanie danych (ochrona przed XSS), czytelna obsługa błędów API w interfejsie, analiza błędów powstających podczas ręcznej implementacji i wzorzec do samodzielnego napisania pozostałych funkcji. |
| Dokumentacja (`README.md`, `notatki/Notatka_projektowa.md`) | Redakcja, strukturyzacja oraz weryfikacja spójności dokumentacji z kodem i wymaganiami kamieni milowych. | Zapewnienie kompletności opisu API, architektury, konfiguracji i przebiegu prac. |

Cały kod projektu został przejrzany, przetestowany i jest w pełni rozumiany przez obu członków zespołu, którzy potrafią go omówić i modyfikować.
