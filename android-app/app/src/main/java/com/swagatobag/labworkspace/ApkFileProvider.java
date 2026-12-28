package com.swagatobag.labworkspace;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;

/**
 * Minimal zero-dependency read-only ContentProvider that exposes only the
 * downloaded update APK (<cacheDir>/updates/LabWorkspace.apk) to Android's
 * system package installer.
 */
public class ApkFileProvider extends ContentProvider {

    public static final String AUTHORITY = "com.swagatobag.labworkspace.apkprovider";
    public static final String UPDATE_FILE_NAME = "LabWorkspace.apk";

    public static File getUpdateFile(android.content.Context ctx) {
        File dir = new File(ctx.getCacheDir(), "updates");
        if (!dir.exists()) dir.mkdirs();
        return new File(dir, UPDATE_FILE_NAME);
    }

    public static Uri getUpdateUri() {
        return Uri.parse("content://" + AUTHORITY + "/" + UPDATE_FILE_NAME);
    }

    @Override
    public boolean onCreate() {
        return true;
    }

    private File resolveSafeFile(Uri uri) throws FileNotFoundException {
        if (getContext() == null) throw new FileNotFoundException("No context");
        String seg = uri.getLastPathSegment();
        if (!UPDATE_FILE_NAME.equals(seg)) {
            throw new FileNotFoundException("Denied: " + seg);
        }
        File f = getUpdateFile(getContext());
        if (!f.exists() || !f.isFile()) {
            throw new FileNotFoundException("Update APK not found");
        }
        return f;
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        File f = resolveSafeFile(uri);
        return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public String getType(Uri uri) {
        return "application/vnd.android.package-archive";
    }

    @Override
    public Cursor query(Uri uri, String[] projection, String selection, String[] selectionArgs, String sortOrder) {
        try {
            File f = resolveSafeFile(uri);
            String[] cols = projection != null ? projection : new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
            MatrixCursor cursor = new MatrixCursor(cols, 1);
            Object[] row = new Object[cols.length];
            for (int i = 0; i < cols.length; i++) {
                if (OpenableColumns.DISPLAY_NAME.equals(cols[i])) row[i] = f.getName();
                else if (OpenableColumns.SIZE.equals(cols[i])) row[i] = f.length();
            }
            cursor.addRow(row);
            return cursor;
        } catch (FileNotFoundException e) {
            return null;
        }
    }

    @Override
    public Uri insert(Uri uri, ContentValues values) { return null; }

    @Override
    public int delete(Uri uri, String selection, String[] selectionArgs) { return 0; }

    @Override
    public int update(Uri uri, ContentValues values, String selection, String[] selectionArgs) { return 0; }
}
