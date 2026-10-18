# TaskFlow Cloud: первое управляемое развёртывание

Дата проверки: 18 октября 2026 года. Руководство для первого запуска React +
FastAPI + PostgreSQL в Vercel, Render и Supabase.

**Сейчас выполнена только подготовка. Облачное развёртывание не разрешено этим
документом.** Команды ниже подготовлены для последующего ручного выполнения.
Создание проектов, изменение облачных настроек, подключение к реальной базе,
миграции и публикация требуют отдельного согласования. Платные ресурсы, платные
дополнения, домены и изменение биллинга в этот план не входят.

## 1. Что проверено и что пока останавливает релиз

До создания этого руководства рабочая папка была чистой:

- Проект: `C:\Users\Asus\OneDrive\Desktop\Git Project\TaskFlow API`.
- Ветка `main`, локальный HEAD, `origin/main` и фактический GitHub `main` совпали:
  `83604a168e0645b928391d2802b782f0ba978d1e`.
- Все 63 файла изменений production-аудита уже входят в этот коммит.
- Ветка `codex/production-readiness` указывает на тот же коммит. Это историческое
  имя подготовки из отчёта; текущий `main` уже содержит её результат.
- Прочитаны [итоговый отчёт](../PRODUCTION_READINESS_REPORT.md),
  [DEPLOYMENT.md](DEPLOYMENT.md), код настроек и запуска, Alembic, Render и Vercel.
- Новое руководство подготовлено отдельно в `codex/cloud-deployment-guide`.
  Изменения этой фазы относятся только к документации и сохраняются локально.

Дополнительно проверены уже существующие GitHub Actions. Новые workflow не
запускались:

| Проверка коммита `83604a1` | Фактический результат |
|---|---|
| [Dependency and secret checks](https://github.com/A4S8K/TaskFlow/actions/runs/39050758935) | PASS |
| Frontend в [TaskFlow CI](https://github.com/A4S8K/TaskFlow/actions/runs/39050758922) | PASS |
| Docker smoke в том же запуске | PASS |
| [Backend pytest](https://github.com/A4S8K/TaskFlow/actions/runs/39050758922/job/117448679985) | FAIL при сборе тестов: `ModuleNotFoundError: No module named 'start'` в `tests/test_launcher.py` |

Локальные 84 backend, 54 frontend и 6 браузерных тестов из аудита действительно
прошли. Ошибка GitHub относится к импорту тестового модуля: workflow запускает
`pytest -q`, а локальная проверка использовала `python -m pytest -q`, добавляющий
текущую папку backend в путь импорта. Запуск production `python start.py`
выполняет файл напрямую. Само это падение не доказывает отказ приложения.

**Условие релиза:** отдельно исправить команду backend-тестов в workflow на
`python -m pytest -q`, проверить исправление и получить успешный полный CI для
выбранного коммита. Эта фаза не меняет CI. Для выполнения тестов прав создайте
`anon` и `authenticated` как NOLOGIN-роли только в одноразовом CI PostgreSQL перед
миграцией: без них два теста запрета доступа пропускаются. Облачные роли для этого
менять не нужно. Одна замена команды в локальной копии не меняет результат
удалённого workflow.

## 2. Первый ручной шаг — остановка перед облаком

**Сейчас откройте упавший backend job по ссылке выше и подтвердите указанную
ошибку импорта. Сначала нужен исправленный зелёный CI выбранного релиза.**
Не создавайте Render/Vercel сервисы и не запускайте production-миграции до этого.
Последующий облачный шаг после согласования — открыть Supabase Dashboard и
выбрать существующий бесплатный проект либо согласовать создание нового Free
проекта. Если предлагается оплата, карта, upgrade или платное дополнение,
остановитесь. Пароль базы, JWT-секрет и полную строку подключения в чат не
присылайте.

Остальные разделы — заранее подготовленная инструкция, а не поручение выполнить
эти действия сейчас.

## 3. Как соединяются три части

| Часть | Что делает | Что ей нужно |
|---|---|---|
| Vercel | Отдаёт страницы React браузеру | Публичный HTTPS-адрес API Render |
| Render | Проверяет JWT, права и выполняет запросы FastAPI | Секретное подключение PostgreSQL, JWT-секрет и настройки безопасности |
| Supabase | Хранит PostgreSQL | Подключение только со стороны backend/оператора миграций |

TaskFlow сохраняет свою регистрацию, Argon2 и JWT. Supabase Auth и клиент
`supabase-js` для этого запуска не нужны. Браузер не подключается к PostgreSQL.

### Публичные настройки и секреты

| Тип | Примеры | Обращение |
|---|---|---|
| Секреты | Пароль PostgreSQL, полный `DATABASE_URL`, `JWT_SECRET_KEY` | Только защищённые backend-настройки и приватный файл оператора; не Git, чат, терминальный вывод или frontend |
| Конфигурация без паролей | HTTPS origins, имена хостов, CORS, размеры пула, время жизни JWT | Можно документировать; в этом руководстве реальные облачные значения заменены маркерами |
| Материал доверия | Подлинный CA-сертификат базы | Не приватный ключ; важна подлинность. Передаётся через защищённый файл Render |

Все `<МАРКЕРЫ>` ниже нужно заменить фактическими значениями. Это не адреса
существующего развёртывания. Не запускайте команды с незаполненными маркерами.

## 4. Supabase: точные параметры PostgreSQL

После отдельного разрешения на работу с облаком:

1. Выберите бесплатный проект и подходящий регион. Сохраните пароль базы в
   менеджере паролей. Не включайте платный IPv4 add-on ради подключения.
2. Откройте **Connect**. Для постоянного backend на IPv4 используйте **Session
   pooler**, порт **5432**. Прямое подключение также поддерживается, если сеть
   оператора и Render достигает его IPv6/имеющегося IPv4 endpoint.
3. Перепишите Host, Port, Database и User из панели. Для session пользователь
   обычно `postgres.<PROJECT_REF>`, для direct — `postgres`; данные Connect
   имеют приоритет. Имя базы обычно `postgres`: не создавайте `taskflow` вручную
   только потому, что так называлась локальная база.
4. Загрузите подлинный CA из настроек SSL базы. Для Render договоритесь об имени
   файла `supabase-ca.crt`; его путь в работающем сервисе будет
   `/etc/secrets/supabase-ca.crt`. Само добавление secret file может запустить
   deploy, поэтому выполняется лишь в согласованное окно публикации.
5. Составьте URL в приватном редакторе. Специальные символы пароля кодируются
   percent-encoding **внутри пароля**, а не во всём URL.

Шаблон session-подключения для Render — **секрет**, несмотря на показанные здесь
маркеры:

```dotenv
DATABASE_URL=postgresql+psycopg://<SESSION_DB_USER>:<URL_ENCODED_DB_PASSWORD>@<SESSION_POOLER_HOST>:5432/<DATABASE_NAME>?sslmode=verify-full&sslrootcert=/etc/secrets/supabase-ca.crt
DB_POOL_MODE=session
```

Для direct возьмите соответствующие Host/User из Connect и установите
`DB_POOL_MODE=direct`. Эта переменная сама не переключает endpoint в URL.
**Transaction pooler/порт 6543 в этом релизе не поддерживается.** Не ослабляйте
`verify-full` до `require`, `prefer` или `disable`, не подменяйте hostname.

Для локального выполнения миграций нужен тот же endpoint и база, но локальный
путь к CA, например `C:/<PRIVATE_DIRECTORY>/supabase-ca.crt`. Render-путь
`/etc/secrets/...` на Windows не существует. Путь со спецсимволами в query URL
также должен быть корректно URL-кодирован. `sslrootcert=system` — только после
проверки поддержки libpq и доверия к сертификату выбранного endpoint.

Backend подключается доверенным владельцем таблиц, использованным для миграций.
Миграция `0002` включает RLS и закрывает таблицы/последовательности для
`PUBLIC`, `anon`, `authenticated`. Политики доступа через браузер не добавляются.
Не отключайте RLS и не выдавайте этим ролям права для устранения ошибки API.
Новый отдельный runtime DB user требует отдельного проекта прав; не меняйте
модель доступа наугад.

Проверьте лимит подключений проекта. Настройки ниже дают максимум 10 соединений
API для одного процесса, дополнительно нужны резервы для миграций и обслуживания.
Не меняйте Supabase SSL enforcement, grants существующих чужих таблиц или
настройки сети в рамках чтения этого руководства: это отдельные изменения
инфраструктуры. Актуальные defaults Supabase не заменяют проверку реальных grants.

## 5. Render: настройки сервиса и окружения

Планируется **Web Service / Python**, repository `A4S8K/TaskFlow`, root directory
`backend`, один instance, один worker. Выберите разрешённый бесплатный вариант
вручную; `render.yaml` не задаёт plan, и его пропуск не гарантирует отсутствие
платного тарифа. Лимиты/засыпание бесплатного сервиса нужно учитывать при оценке
доступности. Создание/import сервиса само может выполнить первоначальный deploy.

### Обязательные значения для этого релиза

| Переменная | Значение/шаблон | Тип |
|---|---|---|
| `APP_ENV` | `production` | Конфигурация |
| `DEBUG` | `false` | Конфигурация; debug в production запрещён |
| `DATABASE_URL` | Приватный URL из раздела 4 | **Секрет** |
| `JWT_SECRET_KEY` | `<INDEPENDENT_RANDOM_SECRET_AT_LEAST_32_CHARACTERS>` | **Секрет** |
| `FRONTEND_URL` | `https://<VERCEL_HOST>` | Публичный origin |
| `BACKEND_URL` | `https://<RENDER_HOST>` | Публичный origin |
| `CORS_ORIGINS` | `["https://<VERCEL_HOST>"]` | JSON-массив; должен включать FRONTEND_URL |
| `TRUSTED_HOSTS` | `["<RENDER_HOST>"]` | Точные имена, без https, порта и пути |
| `TRUSTED_PROXY_IPS` | `<VERIFIED_INGRESS_PROXY_IP_OR_CIDR_LIST>` | Подтверждённые адреса входящего proxy, через запятую |
| `WEB_CONCURRENCY` | `1` | Обязательное ограничение локального auth limiter |
| `PYTHON_VERSION` | `3.12.15` | Выбор runtime Render из render.yaml |
| `PORT` | Задаёт Render | Не заменять вручную; start.py его читает |

Сгенерируйте независимый случайный JWT-секрет в менеджере паролей, сохраните в
защищённом хранилище и вставьте в поле Render без вывода в терминал. Он не должен
совпадать с паролем базы. Не используйте пример, `CHANGE_ME`, CI-значение или
повтор одного символа. Legacy `JWT_SECRET` поддерживается, но устанавливайте
только каноническое имя. Не задавайте два alias одного параметра.

`TRUSTED_PROXY_IPS` нельзя заполнить примерным диапазоном. Получите подтверждение
реальных ingress proxy IP/CIDR у платформы и проверьте цепочку после разрешённого
запуска. Список **исходящих** IP Render не доказывает адрес входящего proxy.
`*`, `0.0.0.0/0` и `::/0` запрещены. Если достоверного списка пока нет, этот пункт
остаётся BLOCKED; не обходите валидацию приложения.

Домен backend должен входить в `TRUSTED_HOSTS`. Если health probe использует ещё
одно имя Host, добавляйте его только после подтверждения платформой. CORS не
заменяет проверку JWT и прав; не разрешайте `*.vercel.app`, localhost или `*`.

### Остальные поддерживаемые переменные: безопасные текущие defaults

Их можно оставить из кода; для воспроизводимой первой конфигурации сохраните
следующие значения в своей приватной записи настроек:

| Переменная | Значение |
|---|---|
| `JWT_ALGORITHM` | `HS256` — единственный разрешённый |
| `JWT_ISSUER` / `JWT_AUDIENCE` | `taskflow-api` / `taskflow-web` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `30`, допустимо 1–120; legacy alias ACCESS_TOKEN_MINUTES |
| `AUTH_LOGIN_LIMIT` / `AUTH_REGISTER_LIMIT` | `10` / `5` |
| `AUTH_RATE_WINDOW_SECONDS` / `AUTH_RATE_MAX_KEYS` | `60` / `10000` |
| `AUTH_MAX_CONCURRENT` | `2` |
| `DB_POOL_MODE` | `session`, либо `direct` по реальному endpoint |
| `DB_POOL_SIZE` / `DB_MAX_OVERFLOW` | `5` / `5` |
| `DB_POOL_TIMEOUT_SECONDS` / `DB_POOL_RECYCLE_SECONDS` | `10` / `1800` |
| `DB_CONNECT_TIMEOUT_SECONDS` | `10` |
| `DB_STATEMENT_TIMEOUT_MS` / `DB_LOCK_TIMEOUT_MS` | `15000` / `5000` |

В Render значения вводятся как строки. JSON-массив CORS вводите с двойными
кавычками внутри, но без внешних shell-кавычек. Полный перечень сверяется с
`backend/.env.example`. Не загружайте существующий development `.env` целиком.

### Реальные домены до production-настроек

Приложение требует настоящие frontend/backend origins уже при старте и миграциях.
Используйте только домены, подтверждённые соответствующей панелью. Имя проекта
не гарантирует конкретный свободный subdomain. Если мастер выдаёт адрес только
после создания/Deploy, остановитесь для отдельного согласованного bootstrap-плана
получения доменов. Не подставляйте фиктивный домен и не переключайте production
в development для обхода требования. Дополнительные домены покупать не нужно.

## 6. Vercel: только две публичные переменные

Root directory: `frontend`; Framework Preset: **Vite**; output: `dist`.

Для совпадения с проверенным CI нужен Node **22.x**, не ниже **22.13.0**.
Есть особенность: текущий `frontend/package.json` разрешает `>=22.13.0`.
По правилам Vercel такой открытый диапазон выбирает самую новую доступную
подходящую major-версию (сейчас 24.x), даже если в панели выбрано 22.x.
Перед публикацией отдельно закрепите `engines.node` на `22.x` и проверьте CI,
либо отдельно проверьте приложение на фактически выбранной новой версии.
Этот документ не меняет package.json. После согласованной настройки откройте
**Settings → Build and Deployment → Node.js Version** и сверьте реальную версию
в build log; одного выбора в панели при открытом engines-диапазоне недостаточно.

```dotenv
VITE_API_MODE=external
VITE_API_URL=https://<RENDER_HOST>
```

`VITE_API_URL` содержит только origin. Не добавляйте `/api/v1`, `/docs`, query,
пароль или токен. Пути API уже заданы в приложении. Значения VITE попадают в
публичную сборку и её CSP. После изменения адреса нужна новая сборка и публикация.
`same-origin` здесь запрещён: он предназначен для локального Docker/Nginx.

На Vercel не нужны DATABASE_URL, JWT_SECRET_KEY, пароль PostgreSQL, Supabase
service-role/secret/anon keys. Dev/Preview не следует автоматически подключать к
production-базе. Начните с явно выбранного Production environment и стабильного
подтверждённого frontend origin. Не подключайте Git integration или не нажимайте
Deploy до разрешения: создание проекта может начать публикацию. Контроль preview
и Git auto-deploy нужно согласовать до связывания репозитория.

## 7. Подготовленные команды — выполнять только на разрешённом этапе

### 7.1 Проверка выбранного коммита без обращения к базе

Из корня репозитория, PowerShell:

```powershell
git status --short --branch
git log -1 --oneline
git rev-parse HEAD origin/main
```

Выберите коммит с успешным полным CI. Не начинайте с текущего красного запуска
`83604a1`. Не используйте force push, reset или переписывание истории.

### 7.2 Изолированная локальная копия для оператора миграций

После исправления CI и разрешения production-миграций используйте отдельную
копию релиза и исправленный поддерживаемый Python; cloud runtime закреплён на
3.12.15. Не перезаписывайте текущее окружение разработки.

```powershell
git clone --branch main --single-branch https://github.com/A4S8K/TaskFlow.git "<LOCAL_RELEASE_DIRECTORY>"
Set-Location -LiteralPath "<LOCAL_RELEASE_DIRECTORY>"
git switch --detach "<APPROVED_RELEASE_SHA>"
Set-Location -LiteralPath backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip==26.2
.\.venv\Scripts\python.exe -m pip install -c constraints.txt .
.\.venv\Scripts\python.exe -m pip check
```

Создайте приватный `production.env` **вне репозитория, OneDrive, веб-корня и
публичной папки**. Ограничьте права Windows текущим оператором. Впишите настройки
из раздела 5, включая APP_ENV=production и локальный путь к CA в DATABASE_URL.
Все остальные параметры подключения должны относиться к согласованной базе.
Существующий `backend/.env` не трогайте. Никогда не выполняйте dotenv list/get,
`Get-Content` этого файла или дамп окружения в общий журнал.

### 7.3 Проверка настроек без вывода значений

```powershell
$privateEnv = Read-Host 'Абсолютный путь к закрытому production.env'
if (-not (Test-Path -LiteralPath $privateEnv -PathType Leaf)) { throw 'Файл не найден' }
.\.venv\Scripts\python.exe -m dotenv -f "$privateEnv" run --override -- .\.venv\Scripts\python.exe -c "from app.core.config import get_settings; s=get_settings(); assert s.app_env == 'production', 'APP_ENV must be production'; print('Production settings valid; values hidden')"
if ($LASTEXITCODE -ne 0) { throw 'Стоп: исправьте настройки до подключения к базе' }
```

`dotenv run` передаёт значения дочернему процессу. Флаг `--override` не даёт
случайно унаследованным development переменным заменить приватную конфигурацию.
Проверка не выводит URL/секрет и не подключается к базе.

### 7.4 Отдельная разрешённая миграция PostgreSQL

Перед выполнением оператор приватно сверяет endpoint, базу и владельца с панелью
Supabase. Если база содержит данные, сначала нужна проверенная резервная копия
по [BACKUP_RECOVERY.md](BACKUP_RECOVERY.md). Это уже реальная запись в облачную
базу и требует отдельного разрешения.

Из `backend`, в том же PowerShell с `$privateEnv`:

```powershell
.\.venv\Scripts\python.exe -m dotenv -f "$privateEnv" run --override -- .\.venv\Scripts\python.exe -m alembic current
if ($LASTEXITCODE -ne 0) { throw 'Стоп: соединение/current не прошли' }
.\.venv\Scripts\python.exe -m dotenv -f "$privateEnv" run --override -- .\.venv\Scripts\python.exe -m alembic upgrade head
if ($LASTEXITCODE -ne 0) { throw 'Стоп: миграция не прошла' }
.\.venv\Scripts\python.exe -m dotenv -f "$privateEnv" run --override -- .\.venv\Scripts\python.exe -m alembic current
if ($LASTEXITCODE -ne 0) { throw 'Стоп: ревизия не проверена' }
.\.venv\Scripts\python.exe -m dotenv -f "$privateEnv" run --override -- .\.venv\Scripts\python.exe -m alembic check
if ($LASTEXITCODE -ne 0) { throw 'Стоп: схема расходится с моделями' }
```

На пустой базе первое current может не показать ревизию. После upgrade ожидается
`0002 (head)`, а check должен подтвердить отсутствие новых операций. Успешное
реальное подключение с verify-full проверяет сертификат и hostname выбранного
endpoint. Ошибку TLS нельзя лечить отключением TLS. Не публикуйте сырые журналы.
Проверьте RLS/эффективные grants запросами из
[DATABASE_MIGRATIONS.md](DATABASE_MIGRATIONS.md): пять таблиц, RLS включён,
неожиданных политик нет, anon/authenticated не читают/не меняют таблицы и sequences.
SQL по pg_stat_ssl за pooler сам по себе не доказывает TLS клиент→pooler.

Не используйте `create_all`, ручное создание таблиц, `alembic stamp`, downgrade,
drop или restore production вместо upgrade. У этого релиза последовательность
`0001 → 0002`. Изменения прав других таблиц не входят в миграцию TaskFlow.

### 7.5 Команды Render — Linux-поля панели

Build Command, точно как в render.yaml:

```sh
python -m pip install --upgrade pip==26.2 && python -m pip install --no-cache-dir -c constraints.txt .
```

Start Command:

```sh
python start.py
```

Health Check Path: `/ready`. Не добавляйте `alembic upgrade head &&` в Start
Command. `backend/start.py` только проверяет настройки и запускает Uvicorn;
Docker CMD вызывает тот же файл. В render.yaml нет preDeployCommand. На тарифах,
где pre-deploy недоступен, отдельная локальная миграция выше остаётся рабочим
вариантом: не покупайте платный тариф ради такого hook.

После разрешения: подтвердить Free plan, сохранить реальные env/CA и выполнить
первую ручную публикацию выбранного коммита. Последующие automatic deploys должны
оставаться выключенными. Изменение secret files, создание сервиса и часть кнопок
Save сами могут запустить deploy; для обычных env выбирайте Save only, если
публикация пока не разрешена. Публичный HTTPS обслуживает Render; входящие
forwarded headers доверяются только согласованным proxy IP/CIDR.

### 7.6 Команды Vercel

В панели проекта с Root Directory `frontend`:

```sh
# Install Command
npm ci
# Build Command
npm run build
```

Output Directory: `dist`. Обе VITE-переменные задаются до сборки. После проверки
здорового backend и отдельного разрешения оператор вручную нажимает Deploy для
согласованного релиза. Не запускайте Vercel CLI/import/link как безобидную
проверку: эти действия могут создавать ресурсы или включать автопубликации.

## 8. Порядок разрешённых операций и проверка облака

Последовательность после зелёного CI и отдельных разрешений:

1. Подтвердить бесплатный Supabase проект, endpoint и CA.
2. Подтвердить реальные домены и входящие proxy; согласовать действия создания
   сервисов, если именно они нужны для получения доменов.
3. Подготовить backend env, приватно проверить настройки, выполнить отдельно
   разрешённые миграции и проверить revision/RLS/grants.
4. Вручную развернуть Render и проверить HTTPS health/readiness.
5. Задать публичный API origin в Vercel и вручную развернуть frontend.
6. Подтвердить точный FRONTEND_URL/CORS, выполнить при необходимости согласованный
   backend redeploy и повторить проверки.
7. Проверить auth, интерфейс и восстановление; записать реальные результаты.

Примеры запросов после разрешённой публикации, только с настоящими публичными
адресами. Здесь нет паролей и Authorization-токенов:

```powershell
$apiOrigin = 'https://<RENDER_HOST>'
$frontendOrigin = 'https://<VERCEL_HOST>'
curl.exe --fail --silent --show-error "$apiOrigin/health"
curl.exe --fail --silent --show-error "$apiOrigin/ready"
curl.exe -i -X OPTIONS "$apiOrigin/api/v1/projects" -H "Origin: $frontendOrigin" -H 'Access-Control-Request-Method: GET' -H 'Access-Control-Request-Headers: authorization,content-type,accept-language'
curl.exe -i -X OPTIONS "$apiOrigin/api/v1/projects" -H 'Origin: https://untrusted.example.invalid' -H 'Access-Control-Request-Method: GET' -H 'Access-Control-Request-Headers: authorization'
```

Разрешённый origin получает точный Access-Control-Allow-Origin; посторонний —
не получает права читать ответ (в текущем middleware preflight отклоняется).
CORS не запрещает обращения небраузерных клиентов и не заменяет авторизацию.

### Чек-лист оператора — всё облачное пока NOT TESTED/BLOCKED

- [ ] Полный CI выбранного SHA успешен, backend tests собираются; role-denial
  тесты выполняются на одноразовых ролях CI, а не молча пропускаются.
- [ ] Нет платных ресурсов, платных дополнений и неожиданных автопубликаций.
- [ ] Реальный verify-full/CA/hostname работает для выбранного direct/session
  endpoint; строка подключения не попала в браузер, Git и журналы.
- [ ] Alembic показывает `0002 (head)`, check успешен; RLS/grants соответствуют
  инструкции. `/ready` делает SELECT 1, но **не проверяет наличие таблиц**.
- [ ] `/health` возвращает минимальный status/service; `/ready` — 200 при доступной
  базе. При отказе базы readiness не считается успешным из-за редиректа.
- [ ] Внутренние GET health probes могут быть HTTP; снаружи HTTPS и сертификаты
  проверены. API/docs перенаправляют HTTP, Host и forwarded headers не подделываются.
- [ ] Один worker/instance, лимит пула и задержки укладываются в выбранный план;
  проверено поведение health probe при медленной базе.
- [ ] Vercel использует нужный HTTPS API, нет mixed content и нарушений CSP.
- [ ] Версия Node в Vercel build log совпадает с проверенной; открытый engines
  диапазон не привёл к непроверенной major-версии.
- [ ] `/app`, `/app/projects`, `/app/settings` открываются и обновляются без
  hosting 404; JS/CSS имеют правильные MIME, отсутствующий asset не отдаёт HTML.
- [ ] На одноразовых тестовых записях: регистрация → вход → проект → задача →
  обновление → выход; проверены 401 и запрет доступа к чужому проекту.
- [ ] en/ru/kk, светлая/тёмная/системная тема работают. Refresh требует входа:
  это ожидаемое хранение JWT только в памяти. Выход очищает память браузера,
  уже выданный JWT остаётся действительным до короткого срока expiry.
- [ ] Проверены разрешённый и посторонний CORS origins и Authorization preflight.
- [ ] Секреты и сырые traceback не видны в Swagger, network, bundle и логах.
- [ ] Назначены backup/retention, проверен доступ к закрытой копии и отдельное
  тестовое восстановление. Бесплатный план не считается гарантией backups/PITR.
- [ ] Результаты записаны как PASS/FAIL/BLOCKED/NOT TESTED с датой и SHA.
  Local PASS из аудита не заменяет облачный результат.

При неудаче остановите следующий этап. Не отключайте TLS, RLS, CORS/Host
валидацию, строгую CSP, JWT-проверки или rate limits ради зелёного статуса.
Повторное восстановление production, смена ключей, прав и сетевых правил требуют
отдельного согласования.

## 9. Источники и дальнейшие документы

Сверено 17–18 октября 2026 года с реальным кодом и официальными источниками:

- [Supabase: connection modes](https://supabase.com/docs/guides/database/connecting-to-postgres)
- [Supabase: CA/verify-full](https://supabase.com/docs/guides/database/psql)
- [Supabase: изменение default grants](https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically)
- [Render: FastAPI](https://render.com/docs/deploy-fastapi)
- [Render: env, secret files и Save only](https://render.com/docs/configure-environment-variables)
- [Render: deploy/pre-deploy](https://render.com/docs/deploys)
- [Vercel: Vite](https://vercel.com/docs/frameworks/frontend/vite)
- [Vercel: Node versions и engines override](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)
- [Подробные настройки](DEPLOYMENT.md), [миграции](DATABASE_MIGRATIONS.md),
  [резервирование](BACKUP_RECOVERY.md), [безопасность](SECURITY.md).
