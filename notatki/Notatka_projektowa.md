# Notatka projektowa - Kontrola dostępu do pomieszczeń

**Zespół:** Adam Wojtkowiak, Maksymilian Stieler  
**Temat projektowy:** 47. Kontrola dostępu do pomieszczeń

---

## Zajęcia 1 - Grupy, temat, repozytorium i szkielet projektu

* Utworzono 2-osobowy zespół, wybrano temat projektowy (`47. Kontrola dostępu do pomieszczeń`) i założono wspólne repozytorium na GitHubie.
* **Adam Wojtkowiak:**
  * Zainicjował repozytorium oraz bazową strukturę katalogów projektu (`backend/`, `frontend/`, `db/`, `notatki/`).
  * Poprawił literówkę w nazwie projektu i pliku `README.md`.
  * Przygotował wstępny szkielet 3 kontenerów (`frontend`, `backend`, `db`) w `docker-compose.yml` wraz z nazwą projektu `kontrola-dostepu`, ujednolicił ścieżki i port dostępu (`8080`) oraz dodał testowe sprawdzenie połączenia backendu z bazą danych.
* **Maksymilian Stieler:**
  * Współuczestniczył w wyborze tematu, podziale ról w zespole (backend i baza danych / frontend) oraz ustaleniu założeń komunikacji HTTP/JSON między kontenerami.
* **Wykorzystanie AI:**
  * Szkielet 3 kontenerów przygotowany na podstawie materiałów z wykładu został dodatkowo zweryfikowany przy pomocy AI pod kątem poprawności konfiguracji Dockera i `docker-compose.yml`.

---

## Zajęcia 2 - Trzy kontenery i komunikacja w sieci Compose

* Uruchomiono komplet 3 kontenerów komunikujących się w wewnętrznej sieci Docker Compose: backend testuje połączenie z PostgreSQL, a frontend pobiera z backendu odpowiedź JSON ze statusem systemu.
* **Adam Wojtkowiak:**
  * Skonfigurował mechanizmy `healthcheck` oraz zależności startu (`depends_on` z `condition: service_healthy`: `db` -> `backend` -> `frontend`).
  * Ujednolicił ścieżkę endpointu statusu (`/healthy` -> `/health`), dodał `.venv` do `.gitignore` i `.dockerignore` oraz uzupełnił opis uruchomienia w `README.md`.
* **Maksymilian Stieler:**
  * Zweryfikował poprawność połączenia backendu z bazą danych oraz zaktualizował dokumentację endpointu statusu `/health` w `README.md`.

---

## Zajęcia 3 (KM1) - Pierwszy Kamień Milowy i wstępne API

* **Kamień Milowy 1:** zaprezentowano działający szkielet 3 kontenerów (frontend pobierający JSON z `/api/health`, backend łączący się z bazą PostgreSQL).
* **Adam Wojtkowiak i Maksymilian Stieler (wspólnie):**
  * Po ujawnieniu wymagań dot. backendu opracowano wstępną strukturę REST API (min. 4 endpointy: `GET /rooms`, `GET /rooms/{room_id}`, `POST /access`, `DELETE /rooms/{room_id}`) oraz zaprojektowano schemat relacyjnej bazy danych i podział prac na kolejny etap.

---

## Zajęcia 4 - Implementacja bazy danych, API backendu oraz widoków frontendu

* **Maksymilian Stieler (Backend i baza danych):**
  * Utworzył skrypt inicjalizujący `db/init.sql` ze schematem 3 powiązanych tabel (`rooms`, `users`, `access_logs`) i danymi startowymi (5 pomieszczeń, 6 użytkowników).
  * Rozbił kod backendu na moduły (`db.py`, `room.py`, `user.py`, `accesscheck.py`, `main.py`) i przełączył sterownik bazy na `psycopg[binary]` (v3).
  * Rozbudował REST API o pozostałe endpointy: `POST /rooms`, `PUT /rooms/{room_id}`, `GET /users`, `POST /users`, `PUT /users/{user_id}`, `PATCH /users/{user_id}/toggle`, `POST /access`, `GET /access/logs`.
* **Adam Wojtkowiak (Frontend i konfiguracja):**
  * Zaktualizował `docker-compose.yml` i dodał szablon zmiennych środowiskowych `.env.example`.
  * Zaimplementował aplikację frontendową z dwoma widokami (`index.html`, `style.css`, `app.js`):
    1. **Symulator drzwi** - czytnik RFID, wybór pomieszczenia, wybór użytkownika/karty oraz podgląd ostatnich zdarzeń.
    2. **Panel administracyjny** - dodawanie, edycja i usuwanie pomieszczeń, zarządzanie użytkownikami/kartami oraz przeglądanie pełnej historii logów.
* **Wykorzystanie AI:**
  * Narzędzia AI wykorzystano wspomagająco przy tworzeniu skryptu frontendu (`frontend/src/app.js`):
    1. Zaproponowanie schematu organizacji funkcji.
    2. Napisanie funkcji `api()` i `updateRoomPlaqueMeta()` oraz podpowiedź użycia `.map()` i formatowania daty `toLocaleString()`.
    3. Wykorzystanie `updateRoomPlaqueMeta()` jako wzorca do ręcznego napisania pozostałych funkcji (`loadRooms`, `loadUsers`, `loadSimLogs`, `loadAdminLogs`).
    4. Analiza błędów pojawiających się podczas ręcznego pisania kodu.

---

## Zajęcia 5 - Walidacja danych, testy automatyczne i dokumentacja API

* **Maksymilian Stieler (Backend i dokumentacja):**
  * Dopracował modele Pydantic (`CreateRoom`, `UpdateRoom`, `CreateUser`, `UpdateUser`, `AccessCheckRequest`) z walidacją długości pól i zakresów poziomów dostępu (`1-5`, kod `422`), normalizacją danych (`rooms.code` i `users.card_id` wielkimi literami) oraz obsługą kodów błędów `404`, `409` i `503`.
  * Rozbudował `README.md` o dokumentację formatu wymiany danych JSON, struktur pól, zasad normalizacji i kodów błędów HTTP.
* **Adam Wojtkowiak (Testy automatyczne i poprawki UI):**
  * Utworzył zestaw testów integracyjnych API w `backend/tests/test_api.py` (`pytest`, FastAPI `TestClient`, `httpx2`), pokrywający `/health`, pełny CRUD pomieszczeń i użytkowników, obsługę duplikatów i walidacji, scenariusze weryfikacji dostępu (przyznany, nieaktywna karta, nieznana karta, brak pokoju) oraz odczyt logów.
  * Dodał fixture `cleanup_test_data` sprzątający rekordy testowe (`TEST-*`) po każdym teście oraz wprowadził poprawkę kolorystyki karty RFID.

---

## Zajęcia 6 (KM2) - Drugi Kamień Milowy i weryfikacja wymagań pod KM3

* **Kamień Milowy 2 (Adam Wojtkowiak i Maksymilian Stieler):**
  * Zaprezentowano działające API backendu wraz ze zwracanymi kodami statusu HTTP, logiką kontroli dostępu i testami automatycznymi.
* **Weryfikacja wymagań bazy danych i frontendu (pod KM3):**
  * **Baza danych:** potwierdzono spełnienie wszystkich wymagań - oficjalny obraz `postgres:17-alpine`, trwały nazwany wolumen `pgdata`, trzy powiązane tabele (`rooms`, `users`, `access_logs`), skrypt inicjalizujący `db/init.sql` (schemat i dane startowe) oraz brak opublikowanego portu bazy (dostęp wyłącznie przez sieć Compose).
  * **Frontend:** potwierdzono spełnienie wszystkich wymagań - dwa osobne widoki (`Symulator drzwi`, `Panel administracyjny`), komunikacja wyłącznie z API backendu przez reverse proxy Nginx (`/api/` -> `http://backend:8080/`) oraz własny `Dockerfile` oparty na `nginx:alpine` bez bind mounta.

---

## Zajęcia 7 - Relacje, dopracowanie frontendu i backendu, integracja na `main` przed KM3

* **Adam Wojtkowiak (Frontend - branch `frontend` zmergowany i usunięty):**
  * `frontend/src/style.css`: naprawiono wyrównanie nagłówka (`.app-header: justify-content: space-between`), poprawiono literówkę w klasie `.modal-actions` dla okien dialogowych edycji oraz usunięto nieużywane klasy i zmienne CSS.
  * `frontend/src/index.html`: zrównano walidację HTML formularzy (`minlength`/`maxlength`) z limitami modeli Pydantic na backendzie oraz dodano kontenery na komunikaty błędów w modalach edycji.
  * `frontend/src/app.js`: dodano funkcję `escapeHtml()` chroniącą tabele i listy przed XSS, naprawiono parsowanie tablicy błędów `422` zwracanej przez FastAPI w `api()`, dodano obsługę błędów (`try/catch`) dla formularzy edycji, usuwania pokoju, przełączania użytkownika i inicjalizacji aplikacji, poprawiono kolejność odświeżania logów, obsłużono stany puste oraz przeniesiono reset ekranu czytnika RFID do bloku `finally` (eliminując zawieszanie się statusu `BŁĄD`).
  * Przebudowano kontener frontendu, zweryfikowano działanie aplikacji, zmergowano branch `frontend` do `main` i usunięto gałąź `frontend`.
* **Maksymilian Stieler (Backend, relacje i testy - branch `backend` zmergowany do `main`):**
  * `backend/src/room.py`, `user.py`, `accesscheck.py`: dodano `ConfigDict(str_strip_whitespace=True)`, aby ciągi złożone z samych białych znaków były odrzucane kodem `422` przed zapisem do bazy.
  * `backend/src/main.py`: dodano endpoint `DELETE /users/{user_id}` demonstrujący relację `ON DELETE SET NULL` w `access_logs`, dodano logowanie wyjątków bazy danych w `/health`, usunięto przestarzały argument `root_path='/api'` z obiektu `FastAPI` oraz usunięto nieużywaną zależność `sqlalchemy` z `backend/requirements.txt`.
  * `backend/tests/test_api.py`: rozszerzono testy o walidację samych białych znaków, usuwanie użytkownika oraz weryfikację zachowania historii wpisów w `access_logs` (z `first_name = None` i `last_name = None`) po usunięciu użytkownika.
  * Uzupełniono komentarze dokumentujące użycie AI w `backend/src/main.py`, zaktualizowano `README.md` oraz zmergowano branch `backend` do `main`.
* **Wspólne (przygotowanie do prezentacji KM3 na zajęciach 8):**
  * Zintegrowano całość zmian z gałęzi `frontend` i `backend` na gałęzi `main`.
  * Przeanalizowano listę modułów bonusowych do realizacji w dalszej części projektu.
  * Zweryfikowano i uzupełniono `README.md` oraz `notatki/Notatka_projektowa.md` pod kątem wymagań KM1-KM3 i polityki przejrzystości AI.
* **Wykorzystanie AI na Zajęciach 7:**
  * **Frontend (`app.js`):** funkcja `escapeHtml()` (ochrona przed XSS), parsowanie błędów walidacji `422` w `api()`, blok `finally` resetujący czytnik RFID, obsługa błędów `try/catch` oraz obsługa usuwania użytkownika i odświeżania logów w `setupAdmin()`.
  * **Backend (`main.py`):** wygenerowanie endpointu `DELETE /users/{user_id}` (demonstracja `ON DELETE SET NULL`), logowanie wyjątków bazy w `/health` oraz kody statusu HTTP i komunikaty `detail` (`404`, `409`, `503`).
  * **Dokumentacja (`README.md`, `notatki/Notatka_projektowa.md`):** wsparcie w uporządkowaniu i uzupełnieniu dokumentacji względem wymagań przedmiotu.
