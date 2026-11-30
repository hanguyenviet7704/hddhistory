// src/pages/setting/Setting.tsx
// Chỉ còn tab Users: các tab Tags, Avatars, Icons, Roleplay Colors, Quotes,
// In-App Survey, Warm-up đã bỏ khỏi admin (API giữ nguyên).
import { UserIcon } from "@heroicons/react/24/outline";
import UserManagement from "../../components/setting/UserManagement";

const SettingsPage = () => {
  return (
    <div className="p-6 bg-gray-50 min-h-screen">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-wrap space-x-2 mb-6">
          <span className="flex items-center px-4 py-2 rounded-lg text-sm font-medium mb-2 bg-brand-500 text-white">
            <UserIcon className="h-4 w-4 mr-2" />
            Users
          </span>
        </div>
        <UserManagement />
      </div>
    </div>
  );
};

export default SettingsPage;
