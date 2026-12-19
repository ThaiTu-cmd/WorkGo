# WorkGo homepage hero video

A lighter 1280×720 copy (`workgo-pink-purple-waves-720.mp4`, ~0.8 MB) is served to screens up to 1440px wide, and the 1920×1080 copy (`workgo-pink-purple-waves.mp4`, ~1.7 MiB / 1.8 MB) is compressed with H.264 Main profile and `faststart` for larger screens. The `<video>` always renders and attempts muted autoplay regardless of `prefers-reduced-motion`, while the still image stays behind it as a fallback if playback is blocked or fails (with console warnings describing the failure).

The current light and dark hero uses the same [Abstract Pink and Purple Light Particle Waves](https://www.pexels.com/video/abstract-pink-and-purple-light-particle-waves-34567729/) clip by Nicola Narracci. The web-optimized 1920×1080, 10-second MP4 is stored at `public/hero-videos/workgo-pink-purple-waves.mp4` (compressed from the ~4.4 MB fragmented original with `libx264 -preset slow -profile:v main -crf 28 -pix_fmt yuv420p -an -movflags +faststart`), with a Pexels still as `workgo-pink-purple-waves.jpg`. It loops, is muted, and plays at normal speed (1×). CSS recolors the footage emerald in both themes; dark mode also lowers its brightness. Switching themes does not restart the video.

License: [Pexels License](https://www.pexels.com/license/).

The previous [Particles, Green, Abstract Waves](https://pixabay.com/videos/particles-green-abstract-waves-301019/) clip by MAURICIO_BR remains at `public/hero-videos/workgo-green-waves.mp4` for easy comparison or rollback. Its source is pink and cyan despite its title. This web version is tinted emerald, trimmed to 12 seconds, and compressed to 1280×720. Its `.webp` poster is a frame from the web version. License: [Pixabay Content License](https://pixabay.com/service/license-summary/).
