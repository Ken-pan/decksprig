// A gallery worker owns this instance and calls it synchronously.
#[cfg(target_arch = "wasm32")]
mod thumbnail {
    use libwebp_sys::WebPDecodeRGBAInto;
    use webp::{BitstreamFeatures, BitstreamFormat};

    const MAX_EDGE: usize = 480;
    const MAX_INPUT: usize = 1024 * 1024;

    #[unsafe(no_mangle)]
    pub extern "C" fn thumbnail_input() -> *mut u8 {
        super::artwork::artwork_input()
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn thumbnail_rgba() -> *mut u8 {
        super::artwork::artwork_output()
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn thumbnail_decode(length: usize) -> u32 {
        decode(length, MAX_INPUT, MAX_EDGE)
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn full_decode(length: usize) -> u32 {
        decode(length, super::artwork::LIMIT, 2048)
    }

    fn decode(length: usize, max_input: usize, max_edge: usize) -> u32 {
        if length == 0 || length > max_input {
            return 0;
        }
        // The input and output point at distinct bounded buffers owned by this instance.
        let input = unsafe { std::slice::from_raw_parts(thumbnail_input(), length) };
        let Some(features) = BitstreamFeatures::new(input) else {
            return 0;
        };
        let width = features.width() as usize;
        let height = features.height() as usize;
        if width == 0
            || height == 0
            || width > max_edge
            || height > max_edge
            || features.has_animation()
            || !matches!(features.format(), Some(BitstreamFormat::Lossless))
        {
            return 0;
        }
        let decoded = unsafe {
            WebPDecodeRGBAInto(
                input.as_ptr(),
                input.len(),
                thumbnail_rgba(),
                width * height * 4,
                (width * 4) as i32,
            )
        };
        if decoded.is_null() {
            return 0;
        }
        ((width as u32) << 16) | height as u32
    }
}

// Each worker processes one message synchronously. All entry points reuse
// the same buffers and touch only the bytes needed for the current image.
#[cfg(target_arch = "wasm32")]
mod rows;

#[cfg(target_arch = "wasm32")]
mod artwork {
    use std::io::Cursor;

    pub const LIMIT: usize = 4 * 1024 * 1024;
    const MAX_ROWS: usize = (2048 * 4 + 1) * 2048;
    static mut INPUT: [u8; LIMIT] = [0; LIMIT];
    static mut OUTPUT: [u8; MAX_ROWS] = [0; MAX_ROWS];

    #[unsafe(no_mangle)]
    pub extern "C" fn artwork_input() -> *mut u8 {
        (&raw mut INPUT).cast()
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn artwork_output() -> *mut u8 {
        (&raw mut OUTPUT).cast()
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn artwork_decode(length: usize) -> usize {
        if length == 0 || length > LIMIT {
            return 0;
        }
        // The input and output occupy distinct regions in this worker's instance.
        let input = unsafe { std::slice::from_raw_parts(artwork_input(), length) };
        let out = unsafe { std::slice::from_raw_parts_mut(artwork_output(), MAX_ROWS) };
        let mut cursor = Cursor::new(out);
        match super::rows::restore(input, &mut cursor) {
            Ok(()) => cursor.position() as usize,
            Err(_) => 0,
        }
    }
}
