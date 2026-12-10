# Kontrola dostępu do pomieszczeń

System webowy realizowany w architekturze kontenerowej. Obsługuje zarządzanie dostępem do pomieszczeń, użytkownikami oraz historią zdarzeń wejść.

## Skład zespołu

* Adam Wojtkowiak
* Maksymilian Stieler

## Architektura

Projekt składa się z trzech odizolowanych kontenerów zarządzanych przez `docker-compose`:

* **Frontend (`nginx:alpine`)** - serwuje pliki statyczne (`index.html`, `style.css`, `app.js`) z poziomu własnego obrazu (bez bind mounta) oraz działa jako reverse proxy, przekierowując zapytania z prefiksem `/api/` do kontenera backendu (`http://backend:8080/`). Jest to jedyny kontener publikujący port na hoście (`8080:80`).
* **Backend (`python:3.15-slim`, `FastAPI`, `psycopg`, `uvicorn`)** - wystawia REST API komunikujące się w formacie JSON, waliduje dane wejściowe (Pydantic) oraz realizuje logikę weryfikacji dostępu.
* **Baza danych (`postgres:17-alpine`)** - relacyjna baza PostgreSQL na oficjalnym obrazie z trwałym wolumenem `pgdata`, skryptem inicjalizującym `db/init.sql` oraz mechanizmem `healthcheck`. Port bazy nie jest publikowany na hoście; dostęp odbywa się wyłącznie przez wewnętrzną sieć Docker Compose.

### Schemat relacji w bazie danych

* `rooms` - lista pomieszczeń (`id`, unikalny `code`, `name`, `min_access_level`, `is_active`).
* `users` - lista użytkowników i kart RFID (`id`, `first_name`, `last_name`, unikalny `card_id`, `access_level`, `is_active`).
* `access_logs` - historia prób dostępu powiązana kluczami obcymi z `rooms(id)` (`ON DELETE CASCADE`) oraz `users(id)` (`ON DELETE SET NULL`, co zachowuje historię zdarzeń po usunięciu użytkownika).

## Instrukcja uruchomienia

### 1. Wymagania wstępne
* Zainstalowany **Docker** oraz **Docker Compose**.

### 2. Konfiguracja zmiennych środowiskowych
Skopiuj plik `.env.example` do pliku `.env` w głównym katalogu projektu i uzupełnij wartości (unikaj znaków specjalnych URI takich jak `@`, `:`, `/` w `POSTGRES_PASSWORD`).

Przykładowa zawartość `.env`:
```env
POSTGRES_USER=admin
POSTGRES_PASSWORD=tajne_haslo
POSTGRES_DB=kontrola_dostepu
```

### 3. Budowanie i uruchomienie kontenerów
```bash
docker compose up --build -d
```

### 4. Weryfikacja działania i testy
* **Aplikacja webowa (Frontend):** `http://localhost:8080`
* **Endpoint statusu (przez proxy):** `http://localhost:8080/api/health`
* **Testy automatyczne API (`pytest`):**
```bash
docker compose exec backend pytest -v
```

Zatrzymanie kontenerów:
```bash
docker compose down
```

Zatrzymanie wraz z usunięciem wolumenu bazy (czysta inicjalizacja `db/init.sql`):
```bash
docker compose down -v
```

## Format wymiany danych (JSON)

Komunikacja z API odbywa się w formacie **JSON** (UTF-8). Zapytania kierowane przez kontener frontendu (port `8080`) wymagają prefiksu `/api` (np. `http://localhost:8080/api/rooms`). Żądania `POST` i `PUT` wymagają nagłówka:

```http
Content-Type: application/json
```

### Ogólne zasady normalizacji i błędów

* **Normalizacja tekstu:** białe znaki na początku i końcu są usuwane przed walidacją (`str_strip_whitespace=True`), a identyfikatory `rooms.code` oraz `users.card_id` są konwertowane na wielkie litery (np. `" test-01 "` -> `"TEST-01"`).
* **Kody błędów HTTP:**
  * `404 Not Found` - zasób (pokój lub użytkownik) nie istnieje.
  * `409 Conflict` - naruszenie unikalności (`rooms.code` lub `users.card_id` już istnieje).
  * `422 Unprocessable Entity` - błąd walidacji danych wejściowych (zbyt krótkie/puste pola lub poziom spoza zakresu `1-5`).
  * `503 Service Unavailable` - brak połączenia backendu z bazą danych (`/health`).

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

Przykładowa odpowiedź (`201 Created`):
```json
{
  "id": 1,
  "code": "TEST-01",
  "name": "Pokój testowy",
  "min_access_level": 3,
  "is_active": true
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

## Wykorzystanie AI (Polityka AI)

Zgodnie z wymogiem przejrzystości narzędzia AI były wykorzystywane wspomagająco oraz każdy fragment, w którym było użyte jest oznaczony w komentarzach w kodzie.