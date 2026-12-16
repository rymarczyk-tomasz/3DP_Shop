# 3DP Shop • Codex

Pracuj po polsku. Przed zmianami przeczytaj [wspólne zasady projektu](CLAUDE.md) i [stan prac](docs/STATUS.md). Stosuj opisane tam konwencje, podział odpowiedzialności i procedury testowe. Sprawdź bieżącą gałąź, git status, ostatnie zmiany i powiązane PR. Zachowaj lokalne zmiany użytkownika. Jeśli status i kod się różnią, opisz rozbieżność przed wyborem następnego zadania.

## Praca etapami

1. W [planie etapów](docs/PROMPTS.md) znajdź bieżące zadanie. Ustal, czy jego PR jest już w main. Przedstaw plan plików i decyzji zgodnie z CLAUDE.md.
2. Dla funkcji sprawdź [wymagania](docs/REQUIREMENTS.md) i [architekturę](docs/ARCHITECTURE.md). Przy zmianach UI uwzględnij [design](docs/DESIGN.md) i Safari. Dla stron publicznych sprawdź [SEO](docs/SEO.md). Dla danych i integracji obowiązują [zasady bezpieczeństwa](docs/SECURITY.md).
3. Użyj Node.js 22 lub nowszego zgodnie z package.json. Podczas pracy testuj zmieniony obszar. Na koniec etapu wykonaj kolejno npm run lint, npm run typecheck i npm test. Integrację i E2E uruchamiaj osobno według [README](README.md), na danych testowych.
4. Uzupełnij docs/STATUS.md o datę, zakres, wyniki i kolejny krok. Zaktualizuj właściwy etap w docs/PROMPTS.md. Zaznacz, gdzie zmiana jest dostępna i czy została scalona. Nie zapisuj sekretów ani rzeczywistych danych zamówień.
