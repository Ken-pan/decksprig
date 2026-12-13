// DSR1 stores the original PNG framing, per-row filters and lossless pixels.
// DSR2 uses the same framing but leaves IDAT chunking and zlib compression
// to the host. The builder verifies the complete hash for both variants.
use std::io::{self, Read, Write};
use webp::{BitstreamFeatures, BitstreamFormat, Decoder};

pub const MAGIC: &[u8; 4] = b"DSR1";
const LIMIT: usize = 4 * 1024 * 1024;

fn paeth(a: u8, b: u8, c: u8) -> u8 {
    let da = b.abs_diff(c);
    let db = a.abs_diff(c);
    let dc = (a as i16 + b as i16 - 2 * c as i16).unsigned_abs();
    if da <= db && da as u16 <= dc {
        a
    } else if db as u16 <= dc {
        b
    } else {
        c
    }
}

fn filter_row(kind: u8, channels: usize, row: &[u8], up: &[u8], out: &mut [u8]) -> io::Result<()> {
    out[0] = kind;
    for (i, &v) in row.iter().enumerate() {
        let left = if i >= channels { row[i - channels] } else { 0 };
        let above = up[i];
        let predictor = match kind {
            0 => 0,
            1 => left,
            2 => above,
            3 => ((left as u16 + above as u16) / 2) as u8,
            4 => paeth(
                left,
                above,
                if i >= channels { up[i - channels] } else { 0 },
            ),
            _ => return Err(io::ErrorKind::InvalidData.into()),
        };
        out[i + 1] = v.wrapping_sub(predictor);
    }
    Ok(())
}

pub fn restore(
    mut input: impl Read,
    mut output: impl Write,
) -> Result<(), Box<dyn std::error::Error>> {
    let mut bytes = Vec::new();
    input
        .by_ref()
        .take(LIMIT as u64 + 1)
        .read_to_end(&mut bytes)?;
    if bytes.len() < 65
        || bytes.len() > LIMIT
        || !(bytes.starts_with(MAGIC) || bytes.starts_with(b"DSR2"))
    {
        return Err("Invalid PNG envelope".into());
    }
    let prefix_len = u32::from_be_bytes(bytes[4..8].try_into()?) as usize;
    if !(41..=65536).contains(&prefix_len) || bytes.len() < 8 + prefix_len + 16 {
        return Err("Invalid PNG header".into());
    }
    let (prefix, rest) = bytes[8..].split_at(prefix_len);
    let (suffix, rest) = rest.split_at(16);
    let width = u32::from_be_bytes(prefix[16..20].try_into()?);
    let height = u32::from_be_bytes(prefix[20..24].try_into()?);
    let channels = match prefix[25] {
        2 => 3,
        6 => 4,
        _ => return Err("Unsupported color type".into()),
    };
    if !(1..=2048).contains(&width)
        || !(1..=2048).contains(&height)
        || rest.len() <= height as usize
    {
        return Err("Invalid PNG dimensions".into());
    }
    let (filters, data) = rest.split_at(height as usize);
    let info = BitstreamFeatures::new(data).ok_or("Invalid WebP")?;
    if info.width() != width
        || info.height() != height
        || info.has_animation()
        || !matches!(info.format(), Some(BitstreamFormat::Lossless))
    {
        return Err("Incompatible WebP".into());
    }
    let image = Decoder::new(data).decode().ok_or("Cannot decode WebP")?;
    let stride = width as usize * channels;
    let source_channels = if info.has_alpha() { 4 } else { 3 };
    let scanlines = |write: &mut dyn FnMut(&[u8]) -> io::Result<()>| -> io::Result<()> {
        let mut previous = vec![0; stride];
        let mut row = vec![0; stride];
        let mut filtered = vec![0; stride + 1];
        for (&kind, source) in filters
            .iter()
            .zip(image.chunks_exact(width as usize * source_channels))
        {
            if source_channels == channels {
                row.copy_from_slice(source);
            } else if channels == 4 {
                for (rgb, rgba) in source.chunks_exact(3).zip(row.chunks_exact_mut(4)) {
                    rgba[..3].copy_from_slice(rgb);
                    rgba[3] = 255;
                }
            } else {
                return Err(io::ErrorKind::InvalidData.into());
            }
            filter_row(kind, channels, &row, &previous, &mut filtered)?;
            write(&filtered)?;
            std::mem::swap(&mut row, &mut previous);
        }
        Ok(())
    };
    if bytes.starts_with(MAGIC) {
        output.write_all(prefix)?;
        let mut encoder = fdeflate::Compressor::new(&mut output)?;
        scanlines(&mut |line| encoder.write_data(line))?;
        encoder.finish()?.write_all(suffix)?;
    } else {
        scanlines(&mut |line| output.write_all(line))?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn predictors_use_original_neighbors_and_wrap() {
        let mut out = [0; 7];
        let row = [12, 20, 30, 1, 40, 32];
        let up = [8, 10, 30, 6, 12, 34];
        for (kind, expected) in [
            (0, row),
            (1, [12, 20, 30, 245, 20, 2]),
            (2, [4, 10, 0, 251, 28, 254]),
            (3, [8, 15, 15, 248, 24, 0]),
            (4, [4, 10, 0, 245, 20, 254]),
        ] {
            filter_row(kind, 3, &row, &up, &mut out).unwrap();
            assert_eq!(out[1..], expected);
        }
        assert!(filter_row(5, 3, &row, &up, &mut out).is_err());
    }
}
