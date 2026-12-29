<p align="center">
  <a href="https://dertoofficial.github.io/Cronakin/"><img src="site/cover.jpg" width="100%" alt="Cronakin — пошаговая стратегия для двоих"></a>
</p>

<p align="center">
  <strong><a href="https://dertoofficial.github.io/Cronakin/game/#tutorial">Пройти обучение в браузере</a></strong> &#160; · &#160;
  <strong><a href="https://github.com/dertoofficial/Cronakin/releases/download/v1.0.0-beta.6/Cronakin-1.0.0-beta.6-Setup.exe">Скачать для Windows</a></strong> &#160; · &#160;
  <a href="https://dertoofficial.github.io/Cronakin/">Сайт</a> &#160; · &#160;
  <a href="https://github.com/dertoofficial/Cronakin/releases">Все версии</a>
</p>

<p align="center">
  <a href="https://github.com/dertoofficial/Cronakin/actions/workflows/checks.yml"><img alt="Проверки" src="https://github.com/dertoofficial/Cronakin/actions/workflows/checks.yml/badge.svg?branch=main"></a>
  <a href="https://github.com/dertoofficial/Cronakin/releases/tag/v1.0.0-beta.6"><img alt="Версия" src="https://img.shields.io/github/v/release/dertoofficial/Cronakin?include_prereleases&amp;label=beta&amp;color=7658bc"></a>
</p>

> [!WARNING]
> **Поддерживается только [Cronakin Beta 6](https://github.com/dertoofficial/Cronakin/releases/tag/v1.0.0-beta.6).** Все предыдущие версии официально не поддерживаются. Для сетевой игры обновите оба клиента и сервер комнаты.

## Cronakin

Два королевства, поле 20 × 20 и до четырёх карт на игрока. Можно вложить первые пять маны в добычу, открыть направление технологий или сразу вывести отряд к стене. Победит тот, чей боец удержит вражеский трон три своих хода подряд.

**Cronakin is a turn-based strategy game for two players.** Build a deck, manage mana, research technologies and capture the rival throne. The current beta is in Russian.

| Как играть | Что открыть |
| --- | --- |
| Обучение в браузере | [Браузерная демоверсия](https://dertoofficial.github.io/Cronakin/game/#tutorial) |
| Бесплатная полная версия для Windows x64 | [Установщик EXE](https://github.com/dertoofficial/Cronakin/releases/download/v1.0.0-beta.6/Cronakin-1.0.0-beta.6-Setup.exe) или [переносная версия ZIP](https://github.com/dertoofficial/Cronakin/releases/download/v1.0.0-beta.6/Cronakin-1.0.0-beta.6-win-x64.zip) |
| На двух устройствах | [Запуск сервера для сетевых комнат](#сетевые-комнаты) |

После установки откройте **Cronakin** из меню «Пуск». Если скачали ZIP, распакуйте всю папку и запустите `Cronakin.exe`. [Контрольные суммы SHA-256](https://github.com/dertoofficial/Cronakin/releases/download/v1.0.0-beta.6/SHA256SUMS.txt)

### Первый матч

1. Выберите колоду в главном меню. В первом раунде оба игрока расставляют бойцов и открывают технологии.
2. Перетащите карту на подсвеченную клетку. Шахтёры занимают рабочие места и приносят ману в начале хода.
3. Со второго раунда каждый боец может шагнуть или атаковать. Нажмите **F**, чтобы перейти к следующему бойцу.
4. Разрушьте стену и займите центральную клетку тронного зала. С 13-го раунда стены теряют по 1 HP за раунд. С 21-го раунда за удержание чужой половины начисляются очки контроля. Они решают исход после 40 раундов, если трон не взят. На завершение начатого захвата даётся до двух дополнительных раундов.

[Свод правил](<txt/document/Кодекс королевств.md>) · [Карточки бойцов](https://dertoofficial.github.io/Cronakin/#army)

![Поле боя и панель призыва](site/battle.png)

<details>
<summary>Редактор колоды и древо технологий</summary>

![Выбор колоды](site/deck.webp)
![Древо технологий](site/tree.webp)

</details>

## Запуск из исходников

Для разработки используйте Node.js 22.12+ и npm. Сервер и тесты работают на встроенных модулях Node.js.

```sh
git clone https://github.com/dertoofficial/Cronakin.git
cd Cronakin
npm start
```

Откройте [localhost:8080](http://localhost:8080). Чтобы запустить настольную версию, выполните `npm ci`, затем `npm run desktop`.

### Сетевые комнаты

Запустите `npm start -- --lan` на одном компьютере. Откройте игру, нажмите «Играть с другом», создайте комнату и отправьте ссылку второму игроку в той же сети. Для игры через интернет разместите сервер за HTTPS и открывайте игру по его адресу. На GitHub Pages доступна учебная партия.

Сервер читает порт из `PORT`. Переменная `KINGDOM_DATA_DIR` задаёт каталог сохранения комнат. По умолчанию веб-сервер держит их в памяти до перезапуска.

### Сборка и разработка

| Команда | Результат |
| --- | --- |
| `npm test` | Проверки правил и сетевого сервера |
| `npm ci`, затем `npm run site:build` | Сайт и браузерная версия в `dist/site` |
| `npm run beta:win` | Папка игры для Windows x64 в `dist` |
| `npm run installer:win` | Установщик для Windows x64. Требуются Windows и NSIS 3 с `makensis.exe` в PATH или в переменной `MAKENSIS` |

[Как участвовать в разработке](CONTRIBUTING.md) · [Сообщить об ошибке](https://github.com/dertoofficial/Cronakin/issues/new/choose) · [Авторские права и лицензия](LICENSE)

Создатель и руководитель проекта — **kunov**. Веб-шрифты распространяются на условиях SIL Open Font License. [Golos Text](site/fonts/golos-text-LICENSE.txt) · [Russo One](site/fonts/russo-one-LICENSE.txt)
