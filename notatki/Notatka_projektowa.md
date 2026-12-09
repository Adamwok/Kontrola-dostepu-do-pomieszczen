Zajęcia 1:
Wybrany temat projektowy: 47. Kontrola dostępu do pomieszczeń.
Pierwsze popełnienia:
    1.Zainicjowano repozytorium.
    2.Naprawiono literówkę w nazwie repozytorium i pliku README.md.
    3.Zainicjowana została struktura bazowa projektu (szkielet).
    4.Dodano szkielet 3 kontenerów: backend, frontend oraz DB, na podstawie wiedzy z części wykładowej, dodatkowo sprawdzone za pomocą AI.
    5.Dodano pole nazwa w pliku docker-compose.yml.
    6.Naprawione punkty końcowe w backend oraz frontend. Dodano testowy kod, który testuje działanie połączenie pomiędzy backend a DB.

Zajęcia 2:
    Udane uruchomienie trzech kontenerów. Kontenery łączą się ze sobą przez sieć wewnętrzną. Dodano mechanizm healthcheck: frontend sprawdza stan backend, backend sprawdza stan bazy danych.
    Backend pomyślnie testuje połączenie z bazą danych. Frontend pobiera z backendu JSON ze statusem połączenia z bazą danych.

Zajęcia 3:
    Opracowanie wstępnej struktury API backendu i dodanie 4 pierwszych endpoiontów:
        - GET /rooms
        - GET /rooms/{room_id}
        - POST /access
        - DELETE /rooms/{room_id}

Zajęcia 4:
    Dodano bazę danych i konfigurację:
        - Utworzono skrypt inisjalizujący db/init.sql ze schematem 3 powiązanych tabel (rooms, users, access_logs) oraz danymi startowymi.
        - Zaktualizowano docker-compose.yml i dodano plik .env.example.
    Backend (Maksymilian Stieler):
        - Rozbito kod backendu na moduły (db.py, room.py, user.py, accesscheck.py, main.py).
        - Przełączono połączenie z bazą danych na psycopg[binary] (v3).
        - Rozbudowano API:
            - POST /rooms, PUT /rooms/{room_id}
            -GET /users, POST /users, PUT /users/{user_id}, PATCH /users/{user_id}/toggle
            - POST /access
            - GET /access/logs
    Frontend (Adam Wojtkowiak):
        - Przygotowano aplikację z dwoma widokami, podzieloną na pliki (index.html, style.css, app.js):
            1. Symulator drzwi z czytnikiem RFID, wyborem pomieszczenia, wyborem użytkownika i podglądem ostatnich zdarzeń.
            2. Panel administracyjny do dodawania, edycji i usuwania pomieszczeń, zarządzania użytkownikami/kartami oraz przeglądania pełnych logów.
    
    Użycie AI:
        - Wykorzystano narzędzia AI wspomagając tworzenie skryptu frontendu:
            1. Schemat funkcji i ich wykorzystania.
            2. Funkcje api, updateRoomPlaqueMeta całkowicie napisana przez AI.
            3. Na podstawie funkcji `updateRoomPlaqueMeta` utworzono pozostałe funkcje ręcznie.
            4. Analiza błędów, które powstały w trakcie pisania ręcznie kodu.


Zajęcia 5:
    Backend i walidacja:
        - Zaimplementowano modele Pydantic (CreateRoom, UpdateRoom, CreateUser, UpdateUser, AccessCheckRequest) z walidacją długości pól i zakresów poziomów dostępu (1-5), zwracające kod 422 przy niepoprawnych danych.
        - Dopracowano normalizację danych wejściowych (usuwanie białych znaków oraz konwersja rooms.code i users.card_id na wielkie litery).
        - Obsłużono przypadki brzegowe i kody błędów HTTP: 404 (brak zasobu), 409 (duplikat kodu pokoju lub ID karty), 503 (brak połączenia z bazą danych w /health).
    Testy automatyczne:
        - Utworzono zestaw testów integracyjnych API w backend/tests/test_api.py (pytest, FastAPI TestClient, httpx2).
        - Pokryto testami: /health, pełny CRUD pomieszczeń i duplikaty, walidację danych wejściowych, CRUD i przełączanie statusu użytkowników, weryfikację dostępu (dostęp przyznany, nieaktywna karta, nieznana karta, brak pokoju) oraz odczyt logów.
        - Dodano fixture cleanup_test_data czyszczący dane testowe (prefiks TEST-) po każdym teście.
    Dokumentacja:
        - Rozbudowano README.md o dokumentację formatu wymiany danych JSON, opisy struktur pól, zasady normalizacji oraz kody błędów HTTP.

Zajęcia 6 (KM2):
    Kamień Milowy 2:
        - Zaprezentowano działające API backendu wraz ze zwracanymi kodami statusu HTTP, logiką kontroli dostępu i testami automatycznymi.
    Weryfikacja wymagań bazy danych i frontendu pod KM3:
        - Potwierdzono spełnienie wymagań bazy danych: oficjalny obraz postgres:17-alpine, trwały wolumen pgdata, trzy powiązane tabele, skrypt inicjalizujący init.sql oraz izolacja sieciowa bez publikacji portu bazy.
        - Potwierdzono spełnienie wymagań frontendu: dwa osobne widoki, komunikacja wyłącznie z API backendu przez reverse proxy Nginx (/api/ -> http://backend:8080/) oraz własny Dockerfile oparty na nginx:alpine bez bind mounta.

Zajęcia 7:
    Diagnostyka środowiska i bazy danych:
        - style.css: naprawiono wyrównanie nagłówka (.app-header: justify-content: space-between), poprawiono literówkę klasy .modal-actions dla okien dialogowych edycji oraz usunięto nieużywane klasy i zmienne CSS.
        - index.html: zrównano walidację HTML formularzy (minlength/maxlength) z limitami modeli Pydantic na backendzie oraz dodano kontenery na komunikaty błędów w modalach edycji.
        - app.js: dodano funkcję escapeHtml chroniącą tabele i listy przed XSS, naprawiono parsowanie tablicy błędów 422 zwracanej przez FastAPI w funkcji api(), dodano obsługę błędów (try/catch) dla formularzy edycji, usuwania pokoju, przełączania użytkownika i inicjalizacji aplikacji.
        - app.js: poprawiono kolejność odświeżania logów po usunięciu lub edycji pomieszczeń i użytkowników, obsłużono stany puste (brak pokoi/użytkowników) oraz przeniesiono reset ekranu czytnika RFID do bloku finally, usuwając zawieszanie się statusu BŁĄD.
        - Przebudowano kontener frontendu (docker compose up -d --build frontend), zweryfikowano działanie aplikacji i zatwierdzono zmiany w repozytorium.