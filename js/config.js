export const CONFIG = {
    PHOTO: 'nour.jpeg',          // Keep in the same folder as index.html
    AUDIO: '',                   // Optional: 'music.mp3'

    PARTICLES_DESKTOP: 38000,
    PARTICLES_MOBILE: 18000,

    THEME: 0xffc2de,             // Soft glowing pink

    TEXT_LINES: [
        'I love you Nour',
        "Je t'aime Nour",
        'Ti amo Nour',
        'Te amo Nour',
        'Ich liebe dich Nour',
        'Seni seviyorum Nour',
        'Aku cinta kamu Nour',
        'Jag älskar dig Nour',
        'Ik hou van je Nour',
        'Kocham cię Nour',
    ],
    INTRO_COUNT: 0,              // 0 = Starts directly with the 3D Rose

    TOP_TEXT: 'Happy New Year my baby',
    BOTTOM_TEXT: 'i love you Nourr 😭',

    TIMING: {
        firstText: 2.6,
        text: 1.5,
        textHold: 0.6,
        rose: 3.2,               // Cloud -> Rose bud
        roseHold: 1.2,
        bloom: 4.5,              // Bud -> Full 3D Bloom
        bloomZoom: 4.2,          // Close-up zoom into "I love you Nour"
        bloomHold: 2.0,
        heart: 3.8,              // Rose -> 3D Heart
        heartHold: 5.5,
        portrait: 3.8,
        fireworksDelay: 4.2,
        fireworksLength: 7,
    },

    PORTRAIT: {
        height: 4.8,
        maxWidth: 6.6,
        depth: 0.8,
        bulge: 0.5,
        gamma: 1.1,
        fill: 1.0,
        sharpen: 1.6,
        edge: 1.6,
        vignette: true,
        invert: false,
        duotone: true,
        usePhotoColors: false
    },

    BLOOM: { strength: 0.85, radius: 0.52, threshold: 0.1 },
};