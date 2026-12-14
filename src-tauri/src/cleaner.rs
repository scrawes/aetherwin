use crate::models::{CleanResult, CleanerCategory};
use crate::storage::append_audit_log;
use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use walkdir::WalkDir;

struct CategorySpec {
    id: &'static str,
    name_en: &'static str,
    name_tr: &'static str,
    description_en: &'static str,
    description_tr: &'static str,
    risk: &'static str,
    requires_admin: bool,
    recommended: bool,
    paths: Vec<PathBuf>,
    file_prefix_filter: Option<&'static str>,
    is_recycle_bin: bool,
}

fn env_path(var: &str) -> Option<PathBuf> {
    env::var_os(var).map(PathBuf::from)
}

fn build_specs() -> Vec<CategorySpec> {
    let local_app = env_path("LOCALAPPDATA").unwrap_or_else(|| PathBuf::from(r"C:\Users\Default\AppData\Local"));
    let user_temp = env::temp_dir();

    let mut browser_paths = vec![
        local_app.join(r"Google\Chrome\User Data\Default\Cache\Cache_Data"),
        local_app.join(r"Google\Chrome\User Data\Default\Code Cache"),
        local_app.join(r"Microsoft\Edge\User Data\Default\Cache\Cache_Data"),
        local_app.join(r"Microsoft\Edge\User Data\Default\Code Cache"),
        local_app.join(r"BraveSoftware\Brave-Browser\User Data\Default\Cache\Cache_Data"),
        local_app.join(r"BraveSoftware\Brave-Browser\User Data\Default\Code Cache"),
    ];
    // Add Firefox cache2 directories if present
    let ff_profiles = local_app.join(r"Mozilla\Firefox\Profiles");
    if let Ok(entries) = fs::read_dir(&ff_profiles) {
        for entry in entries.flatten() {
            let cache2 = entry.path().join("cache2");
            if cache2.exists() {
                browser_paths.push(cache2);
            }
        }
    }

    let shader_paths = vec![
        local_app.join("D3DSCache"),
        local_app.join(r"NVIDIA\DXCache"),
        local_app.join(r"NVIDIA\GLCache"),
        local_app.join(r"AMD\DxCache"),
        local_app.join(r"AMD\GLCache"),
    ];

    let crash_paths = vec![
        local_app.join("CrashDumps"),
        PathBuf::from(r"C:\ProgramData\Microsoft\Windows\WER\ReportArchive"),
        PathBuf::from(r"C:\ProgramData\Microsoft\Windows\WER\ReportQueue"),
    ];

    vec![
        CategorySpec {
            id: "user_temp",
            name_en: "User Temporary Files",
            name_tr: "Kullanıcı Geçici Dosyaları",
            description_en: "App installers, extraction leftovers, and temp caches in %TEMP%.",
            description_tr: "%TEMP% klasöründeki kurulum artıkları ve geçici uygulama dosyaları.",
            risk: "safe",
            requires_admin: false,
            recommended: true,
            paths: vec![user_temp],
            file_prefix_filter: None,
            is_recycle_bin: false,
        },
        CategorySpec {
            id: "windows_temp",
            name_en: "Windows System Temp",
            name_tr: "Windows Sistem Geçici Dosyaları",
            description_en: "System-wide temporary logs and files stored in C:\\Windows\\Temp.",
            description_tr: "C:\\Windows\\Temp içindeki sistem geneli geçici dosya ve günlükler.",
            risk: "safe",
            requires_admin: true,
            recommended: true,
            paths: vec![PathBuf::from(r"C:\Windows\Temp")],
            file_prefix_filter: None,
            is_recycle_bin: false,
        },
        CategorySpec {
            id: "browser_caches",
            name_en: "Browser Media & Code Caches",
            name_tr: "Tarayıcı Önbellekleri",
            description_en: "Cache files only for Chrome, Edge, Brave & Firefox. Passwords, cookies, and history are never touched.",
            description_tr: "Chrome, Edge, Brave ve Firefox önbellekleri. Şifreler, çerezler ve geçmiş asla silinmez.",
            risk: "safe",
            requires_admin: false,
            recommended: true,
            paths: browser_paths,
            file_prefix_filter: None,
            is_recycle_bin: false,
        },
        CategorySpec {
            id: "gpu_shader_cache",
            name_en: "DirectX & GPU Shader Cache",
            name_tr: "DirectX & GPU Shader Önbelleği",
            description_en: "Stale DirectX, NVIDIA, and AMD compiled shader caches (automatically rebuilt as needed).",
            description_tr: "Eski DirectX, NVIDIA ve AMD shader önbellekleri (gerektiğinde otomatik yenilenir).",
            risk: "safe",
            requires_admin: false,
            recommended: true,
            paths: shader_paths,
            file_prefix_filter: None,
            is_recycle_bin: false,
        },
        CategorySpec {
            id: "crash_dumps",
            name_en: "Crash Dumps & Error Reports",
            name_tr: "Çökme Dökümleri & Hata Raporları",
            description_en: "Windows Error Reporting archives and local application crash dumps.",
            description_tr: "Windows Hata Raporlama arşivleri ve uygulama çökme dökümleri.",
            risk: "safe",
            requires_admin: false,
            recommended: true,
            paths: crash_paths,
            file_prefix_filter: None,
            is_recycle_bin: false,
        },
        CategorySpec {
            id: "thumbnail_cache",
            name_en: "Explorer Thumbnail Cache",
            name_tr: "Dosya Gezgini Küçük Resim Önbelleği",
            description_en: "Cached icon and image preview databases inside Windows Explorer.",
            description_tr: "Windows Dosya Gezgini küçük resim ve önizleme veritabanları.",
            risk: "safe",
            requires_admin: false,
            recommended: true,
            paths: vec![local_app.join(r"Microsoft\Windows\Explorer")],
            file_prefix_filter: Some("thumbcache_"),
            is_recycle_bin: false,
        },
        CategorySpec {
            id: "windows_update_cache",
            name_en: "Windows Update Download Cache",
            name_tr: "Windows Update İndirme Önbelleği",
            description_en: "Old downloaded update installers in SoftwareDistribution\\Download.",
            description_tr: "SoftwareDistribution\\Download içindeki eski güncelleme paketleri.",
            risk: "moderate",
            requires_admin: true,
            recommended: false,
            paths: vec![PathBuf::from(r"C:\Windows\SoftwareDistribution\Download")],
            file_prefix_filter: None,
            is_recycle_bin: false,
        },
        CategorySpec {
            id: "prefetch",
            name_en: "Windows Prefetch Cache",
            name_tr: "Windows Prefetch Önbelleği",
            description_en: "App launch prefetch traces in C:\\Windows\\Prefetch (Windows rebuilds fresh traces automatically).",
            description_tr: "C:\\Windows\\Prefetch içindeki eski uygulama önyükleme izleri.",
            risk: "moderate",
            requires_admin: true,
            recommended: false,
            paths: vec![PathBuf::from(r"C:\Windows\Prefetch")],
            file_prefix_filter: None,
            is_recycle_bin: false,
        },
        CategorySpec {
            id: "recycle_bin",
            name_en: "Windows Recycle Bin",
            name_tr: "Geri Dönüşüm Kutusu",
            description_en: "Permanently empty deleted items currently sitting in the Recycle Bin.",
            description_tr: "Geri Dönüşüm Kutusunda bekleyen silinmiş dosyaları kalıcı olarak temizler.",
            risk: "moderate",
            requires_admin: false,
            recommended: false,
            paths: vec![PathBuf::from(r"C:\$Recycle.Bin")],
            file_prefix_filter: None,
            is_recycle_bin: true,
        },
    ]
}

fn scan_directory(path: &Path, prefix_filter: Option<&str>) -> (u64, usize) {
    if !path.exists() {
        return (0, 0);
    }
    let mut total_bytes: u64 = 0;
    let mut count: usize = 0;

    let max_depth = if prefix_filter.is_some() { 1 } else { 10 };
    for entry in WalkDir::new(path)
        .follow_links(false)
        .max_depth(max_depth)
        .into_iter()
        .flatten()
    {
        if !entry.file_type().is_file() {
            continue;
        }
        if let Some(prefix) = prefix_filter {
            let fname = entry.file_name().to_string_lossy().to_lowercase();
            if !fname.starts_with(prefix) {
                continue;
            }
        }
        if let Ok(meta) = entry.metadata() {
            total_bytes = total_bytes.saturating_add(meta.len());
            count += 1;
        }
    }
    (total_bytes, count)
}

fn query_recycle_bin() -> (u64, usize) {
    #[cfg(windows)]
    unsafe {
        use std::mem::size_of;
        use windows::core::PCWSTR;
        use windows::Win32::UI::Shell::{SHQueryRecycleBinW, SHQUERYRBINFO};

        let mut info = SHQUERYRBINFO {
            cbSize: size_of::<SHQUERYRBINFO>() as u32,
            i64Size: 0,
            i64NumItems: 0,
        };
        if SHQueryRecycleBinW(PCWSTR::null(), &mut info).is_ok() {
            return (
                info.i64Size.max(0) as u64,
                info.i64NumItems.max(0) as usize,
            );
        }
        (0, 0)
    }
    #[cfg(not(windows))]
    {
        (0, 0)
    }
}

pub fn scan_junk() -> Vec<CleanerCategory> {
    let specs = build_specs();
    specs
        .into_iter()
        .map(|spec| {
            let (size_bytes, file_count) = if spec.is_recycle_bin {
                query_recycle_bin()
            } else {
                let mut sb = 0u64;
                let mut fc = 0usize;
                for p in &spec.paths {
                    let (b, c) = scan_directory(p, spec.file_prefix_filter);
                    sb = sb.saturating_add(b);
                    fc += c;
                }
                (sb, fc)
            };
            CleanerCategory {
                id: spec.id.to_string(),
                name_en: spec.name_en.to_string(),
                name_tr: spec.name_tr.to_string(),
                description_en: spec.description_en.to_string(),
                description_tr: spec.description_tr.to_string(),
                risk: spec.risk.to_string(),
                requires_admin: spec.requires_admin,
                paths: spec
                    .paths
                    .iter()
                    .map(|p| p.to_string_lossy().to_string())
                    .collect(),
                size_bytes,
                file_count,
                recommended: spec.recommended,
            }
        })
        .collect()
}

fn clean_directory(path: &Path, prefix_filter: Option<&str>) -> (u64, usize, usize) {
    if !path.exists() {
        return (0, 0, 0);
    }
    let mut freed: u64 = 0;
    let mut deleted: usize = 0;
    let mut skipped: usize = 0;

    let max_depth = if prefix_filter.is_some() { 1 } else { 10 };
    let entries: Vec<_> = WalkDir::new(path)
        .follow_links(false)
        .max_depth(max_depth)
        .contents_first(true)
        .into_iter()
        .flatten()
        .collect();

    for entry in entries {
        if entry.path() == path {
            continue;
        }
        if entry.file_type().is_file() {
            if let Some(prefix) = prefix_filter {
                let fname = entry.file_name().to_string_lossy().to_lowercase();
                if !fname.starts_with(prefix) {
                    continue;
                }
            }
            let size = entry.metadata().map(|m| m.len()).unwrap_or(0);
            match fs::remove_file(entry.path()) {
                Ok(()) => {
                    freed = freed.saturating_add(size);
                    deleted += 1;
                }
                Err(_) => {
                    skipped += 1;
                }
            }
        } else if entry.file_type().is_dir() && prefix_filter.is_none() {
            let _ = fs::remove_dir(entry.path());
        }
    }

    (freed, deleted, skipped)
}

fn empty_recycle_bin() -> Result<(), String> {
    #[cfg(windows)]
    unsafe {
        use windows::core::PCWSTR;
        use windows::Win32::Foundation::HWND;
        use windows::Win32::UI::Shell::{
            SHEmptyRecycleBinW, SHERB_NOCONFIRMATION, SHERB_NOPROGRESSUI, SHERB_NOSOUND,
        };
        SHEmptyRecycleBinW(
            HWND::default(),
            PCWSTR::null(),
            SHERB_NOCONFIRMATION | SHERB_NOPROGRESSUI | SHERB_NOSOUND,
        )
        .map_err(|e| format!("Recycle bin clean note: {e}"))
    }
    #[cfg(not(windows))]
    {
        Ok(())
    }
}

pub fn clean_categories(category_ids: &[String]) -> CleanResult {
    let specs = build_specs();
    let mut freed_bytes: u64 = 0;
    let mut deleted_files: usize = 0;
    let mut skipped_files: usize = 0;
    let mut categories_cleaned: Vec<String> = Vec::new();
    let mut errors: Vec<String> = Vec::new();

    for spec in specs {
        if !category_ids.iter().any(|id| id == spec.id) {
            continue;
        }
        if spec.is_recycle_bin {
            let (before_bytes, before_files) = query_recycle_bin();
            match empty_recycle_bin() {
                Ok(()) => {
                    freed_bytes = freed_bytes.saturating_add(before_bytes);
                    deleted_files += before_files;
                    categories_cleaned.push(spec.id.to_string());
                }
                Err(e) => {
                    // Recycle bin may simply already be empty (E_UNEXPECTED)
                    if before_files == 0 {
                        categories_cleaned.push(spec.id.to_string());
                    } else {
                        errors.push(e);
                    }
                }
            }
            continue;
        }

        for p in &spec.paths {
            let (f, d, s) = clean_directory(p, spec.file_prefix_filter);
            freed_bytes = freed_bytes.saturating_add(f);
            deleted_files += d;
            skipped_files += s;
        }
        categories_cleaned.push(spec.id.to_string());
    }

    let freed_mb = freed_bytes as f64 / (1024.0 * 1024.0);
    append_audit_log(
        "manual",
        "cleaner",
        format!("Cleaned {} categories", categories_cleaned.len()),
        format!(
            "Reclaimed {:.1} MB ({} files removed, {} locked/skipped)",
            freed_mb, deleted_files, skipped_files
        ),
        errors.is_empty(),
    );

    CleanResult {
        freed_bytes,
        deleted_files,
        skipped_files,
        categories_cleaned,
        errors,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn specs_have_unique_ids() {
        let specs = build_specs();
        let mut ids: Vec<&str> = specs.iter().map(|s| s.id).collect();
        ids.sort();
        ids.dedup();
        assert_eq!(ids.len(), specs.len());
    }
}
