# Высшие государственные награды

Добавлена отдельная первая категория в общем каталоге наград. Она отображается в фильтрах, форме создания/редактирования и карточках. Все существующие категории и записи сохраняются. Новые награды добавляются командованием через интерфейс, не заготовлены заранее.

1. Распакуйте архив в корень проекта с заменой файлов.
2. Выполните в Supabase SQL Editor файл `supabase/manual/06-high-state-awards.sql`.
3. Убедитесь, что SQL выполнен успешно; затем проверьте сборку и отправьте обновление:

```powershell
cd C:\Users\gamer\101-msp
npm.cmd run build
git add lib/referenceSections.ts supabase/manual/06-high-state-awards.sql tests/reference-sections.test.mjs README-HIGH-STATE-AWARDS.md
git commit -m "Add highest state awards category"
git push origin main
```

После деплоя проверьте фильтр «Высшие государственные награды» и возможность выбрать новую категорию при создании/редактировании награды. Новые зависимости не нужны.
