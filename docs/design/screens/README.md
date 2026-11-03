# Ekrany z projektu (referencja dla Claude Code)

Eksport z kanwy „Sklep 3DP – propozycje” (wariant A5). Zdjęcia produktów to placeholdery, a liczby w panelach to dane przykładowe.

| Plik | Ekran |
|---|---|
| 01-sklep-glowna-ciemny / -jasny | Strona główna (oba motywy, przełącznik słońce/księżyc w nagłówku) |
| 02-produkt-ciemny / -jasny | Karta produktu |
| 03-koszyk-ciemny / -jasny | Koszyk z kodem rabatowym i paskiem darmowej dostawy |
| 04-kasa-ciemny / -jasny | Kasa: dostawa, płatność, faktura VAT |
| 05-mobile-ciemny / -jasny | Strona główna na telefonie (390 px) |
| 10-logowanie | Logowanie i rejestracja |
| 11-konto-zamowienia | Panel klienta – zamówienia |
| 20–25-admin-* | Panel admina: pulpit, zamówienia, produkty, edycja produktu, promocje, wysyłka i płatności |

Panel klienta i admina są pokazane tylko w ciemnym motywie. Jasny motyw działa tak samo jak w sklepie (tokeny z `design/tokens.css`).

## Co różni się od aktualnych ustaleń

Ekrany pokazują układ. Tam, gdzie różnią się od dokumentów, wygrywa `docs/DESIGN.md`, `docs/SEO.md` i `docs/LEGAL-TODO.md`:

- **01, 05:** hasło „Broń zawsze pod ręką” zastępuje „Porządek w szafie na broń. Wszystko na swoim miejscu.”, a opis mówi o montażu wewnątrz szafy lub sejfu.
- **01, 05, 22:** produkt „Uchwyt na pistolet pod biurko” w danych przykładowych to „Uchwyt na pistolet do szafy”.
- **02:** bez oceny z Allegro na karcie produktu. Opis nie jest kopiowany z oferty Allegro. „Dostępny · wysyłka w [CZAS]” zastępuje czas wysyłki z `docs/DESIGN.md`.
- **03:** koszyk ma też czas wysyłki przy pozycjach i w podsumowaniu.
- **20:** zamiast KPI „Niski stan” i listy „Kończy się na stanie” jest „Do wydrukowania”.
- **22:** zamiast kolumny „Stan” jest „Dostępność”, filtr „Każdy stan” to filtr dostępności, a przycisku „Import z Allegro” nie ma.
- **23:** sekcja „Magazyn i wysyłka” nie ma pola stanu ani synchronizacji stanu z Allegro; ma dostępność, czas wysyłki, wstrzymanie sprzedaży i limit ilości.
- **10:** bez linku „wejdź jako administrator”, bo to element prototypu.
- **11:** „Dostarczone” jest plakietką neutralną, nie zieloną.
- **21:** zakładki obejmują wszystkie statusy.
- **23–25:** menu jest pełne, jak na ekranach 20–22.
- **25:** integracje to stan i „Testuj połączenie”; klucze są w `.env`, a pobranie jest wyłączone. Allegro to import zamówień, bez wspólnych stanów.
- **25:** nie ma metody „Odbiór osobisty”, bo sklep z niego rezygnuje. Integracje płatności i wysyłki to wybrany operator i broker (do decyzji właściciela, `docs/PROMPTS.md`), a nie na sztywno Przelewy24 i InPost ShipX.
- **04, 25:** „Przelewy24” to nazwa przykładowa. Kasa pokazuje „Płatność online” albo nazwę operatora wybranego przez właściciela.
- **Wszystkie:** kolory obramowań pól, pasków, radio i switcha pochodzą z poprawionych tokenów i różnią się od eksportów.
