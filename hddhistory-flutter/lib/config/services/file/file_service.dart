part of '../services.dart';

class FileService {
  static void _handleError(String message) {
    if (kDebugMode) {
      throw Exception(message);
    }
  }

  static Future<bool> requestStoragePermission() async {
    // Check current status
    PermissionStatus status = await Permission.storage.status;

    // If already granted, return true
    if (status.isGranted) return true;

    // If denied, request permission
    if (status.isDenied) {
      status = await Permission.storage.request();
      return status.isGranted;
    }

    // If permanently denied or restricted, we can't request again, so return false
    if (status.isPermanentlyDenied || status.isRestricted) return false;

    // If we get here, it's an unknown case, so we'll try requesting
    status = await Permission.storage.request();
    return status.isGranted;
  }

  static Future<File?> pickFile() async {
    if (!await requestStoragePermission()) {
      _handleError('Storage permission not granted');
      return null;
    }
    try {
      final result = await FilePicker.pickFiles();
      return result?.files.single.path != null ? File(result!.files.single.path!) : null;
    } catch (e) {
      _handleError('Failed to pick file: $e');
      return null;
    }
  }
}
