//! Frame times, summed up the same way for the native runs and the browser's.

use serde_json::{json, Value};

pub struct Frames {
    /// When each frame began, in milliseconds.
    pub starts: Vec<f64>,
    /// Frames drawn just after the recording started over: that pause isn't the game's.
    pub restarts: Vec<usize>,
}

pub fn percentile(sorted: &[f64], share: f64) -> f64 {
    let n = sorted.len();
    if n == 0 {
        return 0.0;
    }
    sorted[((n as f64 * share).ceil() as usize).clamp(1, n) - 1]
}

pub fn spread(values: &[f64]) -> Value {
    let mut v = values.to_vec();
    v.sort_by(f64::total_cmp);
    let mean = v.iter().sum::<f64>() / v.len().max(1) as f64;
    let at = |s| round(percentile(&v, s));
    json!({ "mean": round(mean), "p50": at(0.5), "p95": at(0.95), "p99": at(0.99), "max": at(1.0) })
}

pub fn round(v: f64) -> f64 {
    (v * 100.0).round() / 100.0
}

impl Frames {
    /// Times between frames, without the pauses to start over and the few frames after each.
    pub fn intervals(&self) -> Vec<f64> {
        let paused = |i: usize| self.restarts.iter().any(|r| i >= *r && i < r + 6);
        (1..self.starts.len()).filter(|i| !paused(*i)).map(|i| self.starts[i] - self.starts[i - 1]).collect()
    }

    /// `target` is the time a frame should take at 72 frames a second.
    pub fn summary(&self, target: f64) -> Value {
        let gaps = self.intervals();
        let total: f64 = gaps.iter().sum();
        let share = |over: f64| round(100.0 * gaps.iter().filter(|g| **g > over).count() as f64 / gaps.len().max(1) as f64);
        let uneven = gaps.windows(2).filter(|w| (w[1] - w[0]).abs() > 4.0).count();
        json!({
            "frames": gaps.len(),
            "fps": round(gaps.len() as f64 * 1000.0 / total.max(0.001)),
            "frameMs": spread(&gaps),
            // Later than one frame at the target by a quarter or more: a refresh was missed.
            "latePercent": share(target * 1.25),
            "unevenPercent": round(100.0 * uneven as f64 / gaps.len().max(1) as f64),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_steady_run_has_no_late_frames() {
        let f = Frames { starts: (0..100).map(|i| i as f64 * 13.9).collect(), restarts: vec![] };
        let s = f.summary(1000.0 / 72.0);
        assert_eq!(s["latePercent"], 0.0);
        assert!((s["fps"].as_f64().unwrap() - 71.94).abs() < 0.1);
    }

    #[test]
    fn starting_over_is_left_out() {
        let mut starts: Vec<f64> = (0..50).map(|i| i as f64 * 10.0).collect();
        starts.extend((0..50).map(|i| 2000.0 + i as f64 * 10.0));
        let f = Frames { starts, restarts: vec![50] };
        assert_eq!(f.summary(13.9)["frameMs"]["max"], 10.0);
        assert_eq!(f.intervals().len(), 99 - 6);
    }

    #[test]
    fn a_missed_refresh_counts_as_late() {
        let f = Frames { starts: vec![0.0, 13.9, 27.8, 48.6, 62.5], restarts: vec![] };
        assert_eq!(f.summary(1000.0 / 72.0)["latePercent"], 25.0);
    }
}
