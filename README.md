# Swipe Reel Social

Сделай 3 точечных улучшения в приложении:
1. Идеальный плеер как в TikTok (без зависаний, без лишних кнопок и без паузы при двойном тапе):
• При загрузке видео отправляй файл в https://api.cloudinary.com/v1_1/jqcbfmx0/video/upload (upload_preset: "ml_default"), а при воспроизведении добавляй в ссылку Cloudinary сжатие q_auto:good,f_auto,w_540 после /video/upload/.
• Рендери в ленте только 3 видео одновременно (activeIndex - 1, activeIndex, activeIndex + 1) с атрибутами playsInline, autoPlay, loop.
• Убери лишнюю кнопку звука из угла: стартуй первое видео в muted, а при первом касании экрана пользователем включай глобальный звук (isMuted = false) для этого и всех последующих видео в ленте. При свайпе на новое видео принудительно вызывай video.play(), чтобы оно никогда не замирало на паузе.
• Раздели одиночный и двойной тап по видео: при двойном тапе (onDoubleClick / два касания быстрее 250 мс) ставь только лайк и показывай анимацию большого сердечка по центру (НЕ ставя видео на паузу); одиночный тап через задержку 250 мс пусть ставит/снимает паузу.
2. Аватарка автора с кнопкой подписки над сердечком:
• В правой колонке действий прямо над иконкой сердечка (лайка) поставь круглую аватарку автора с белой обводкой и маленьким красным кружком + снизу по центру.
• Скрывай +, если это видео текущего пользователя или подписка уже оформлена. При нажатии на + меняй его на галочку ✓, плавно скрывай и отправляй уведомление автору во вкладку «Входящие» с кнопкой «Подписаться в ответ».
3. Первый кадр в профиле вместо чёрного экрана и свайп-просмотр:
• В сетке видео в личном профиле для роликов с Cloudinary подставляй картинку-обложку первого кадра (заменяя /video/upload/ на /video/upload/so_0,w_400,q_auto/ и расширение файла на .jpg), а для остальных видео ставь preload="metadata" и #t=0.1 в конце ссылки, чтобы вместо чёрного квадрата всегда был виден первый кадр.
• При нажатии на любое видео в профиле открывай полноэкранный плеер на нужном ролике, в котором можно свайпать вверх и вниз между всеми видео этого профиля.

Сделай сайт клон тик тока всё сделай как там

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://swipe-reel-social.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/e9868bc7-8e3f-5371-b1f4-d7f643e6293c).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
