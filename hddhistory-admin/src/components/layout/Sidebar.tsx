import {
  BookOpenIcon,
  ClipboardDocumentListIcon,
  PencilSquareIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronDownIcon,
  StarIcon,
  CheckBadgeIcon,
  DocumentTextIcon,
  LightBulbIcon,
  SparklesIcon,
  Cog6ToothIcon,
  PuzzlePieceIcon,
  BellAlertIcon,
  SpeakerWaveIcon,
  SwatchIcon,
  ClockIcon,
  FireIcon as StreakIcon,
  ChatBubbleOvalLeftEllipsisIcon,
  HashtagIcon,
  CalendarDaysIcon,
  NoSymbolIcon,
  AcademicCapIcon,
  PlayCircleIcon,
  ShareIcon,
} from "@heroicons/react/24/outline";
import { useState } from "react";
import { NavLink, useLocation } from "react-router-dom";

interface SidebarProps {
  collapsed: boolean;
  setCollapsed: (value: boolean) => void;
}

// Grouped navigation (collapsible sections). Every item that used to be in the
// flat list still lives here — just organised by domain so the sidebar reads
// like a grouped menu instead of one long list.
const menuGroups = [
  {
    title: "Content",
    items: [
      { name: "Category", icon: PuzzlePieceIcon, path: "/category" },
      { name: "Course", icon: BookOpenIcon, path: "/course" },
      { name: "Lesson", icon: ClipboardDocumentListIcon, path: "/lesson" },
      { name: "Keypoint", icon: StarIcon, path: "/keypoint" },
      { name: "Theory", icon: DocumentTextIcon, path: "/theory" },
      { name: "Exercise", icon: PencilSquareIcon, path: "/exercise" },
      { name: "Video lịch sử", icon: PlayCircleIcon, path: "/history-videos" },
      // Ở Content chứ không ở Operations: việc chính của trang là đọc các câu
      // "chưa có tư liệu" để bổ sung đồ thị tri thức — tức là việc nội dung.
      { name: "Coach lịch sử", icon: AcademicCapIcon, path: "/coach" },
      { name: "Đồ thị tri thức", icon: ShareIcon, path: "/knowledge-graph" },
    ],
  },
  {
    title: "Personalization",
    items: [
      { name: "Study Themes", icon: SwatchIcon, path: "/study-themes" },
    ],
  },
  {
    // The community forum. Moderation comes first because it is the only one of
    // these with a queue: post-moderated content stays up until someone works
    // through the reports.
    title: "Confession",
    items: [
      {
        name: "Kiểm duyệt",
        icon: ChatBubbleOvalLeftEllipsisIcon,
        path: "/community/moderation",
      },
      { name: "Phòng", icon: HashtagIcon, path: "/community/topics" },
      // The team's own identity — the name and picture on every official post.
      {
        name: "Đội ngũ HDDhistory",
        icon: CheckBadgeIcon,
        path: "/community/official-profile",
      },
      {
        name: "Đề xuất phòng",
        icon: LightBulbIcon,
        path: "/community/room-suggestions",
      },
      {
        name: "Câu hỏi của tuần",
        icon: CalendarDaysIcon,
        path: "/community/weekly",
      },
      {
        name: "Khoá quyền đăng",
        icon: NoSymbolIcon,
        path: "/community/sanctions",
      },
      // The sheet behind the info button at the top of the chat room.
      {
        name: "Nội quy nhóm chat",
        icon: BookOpenIcon,
        path: "/community/chat-guide",
      },
    ],
  },
  {
    title: "Operations",
    items: [
      { name: "Lồng tiếng", icon: SpeakerWaveIcon, path: "/voiceover" },
      { name: "Popup streak", icon: StreakIcon, path: "/streak-config" },
      { name: "Lịch ôn", icon: CalendarDaysIcon, path: "/spaced-review-config" },
      // Cạnh "Lịch ôn": câu đã duyệt ở đây thành câu hỏi của phiên ôn.
      { name: "Câu hỏi sinh tự động", icon: SparklesIcon, path: "/generated-questions" },
      // Read-only: what users imported (PDF / YouTube) and the lesson the model
      // wrote back. Named to match its page title rather than the Vietnamese
      // labels around it, so nav and heading agree.
      { name: "User imports", icon: SparklesIcon, path: "/learning-imports" },
      { name: "Thông báo định kỳ", icon: BellAlertIcon, path: "/notifications" },
      // Cuối nhóm, và chỉ đọc: đây là chỗ để TRA khi có gì đó vừa đổi mà không
      // ai nhận, chứ không phải một việc người ta vào đây để làm.
      { name: "Nhật ký thao tác", icon: ClockIcon, path: "/admin-audit" },
    ],
  },
];

export default function Sidebar({ collapsed, setCollapsed }: SidebarProps) {
  const location = useLocation();

  // Every group starts expanded; the header chevron toggles it.
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(menuGroups.map((group) => [group.title, true]))
  );

  const toggleGroup = (title: string) =>
    setOpenGroups((prev) => ({ ...prev, [title]: !prev[title] }));

  // Hàm kiểm tra path có khớp với menu item hoặc các path con
  const isActivePath = (path: string) => {
    const currentPath = location.pathname;
    if (currentPath === path) return true;
    // "/lesson" also matches "/lesson/123", "/lesson/edit"...
    if (currentPath.startsWith(path + "/")) return true;
    return false;
  };

  const renderItem = (item: {
    name: string;
    icon: typeof BookOpenIcon;
    path: string;
  }) => {
    const Icon = item.icon;
    const isActive = isActivePath(item.path);
    return (
      <NavLink
        key={item.name}
        to={item.path}
        title={collapsed ? item.name : undefined}
        className={`
          flex items-center
          ${collapsed ? "justify-center" : "justify-start"}
          px-3 py-1.5 my-0.5 rounded-lg
          transition-all duration-300 ease-in-out
          ${isActive
            ? "bg-brand-50 text-brand-800 shadow-sm border-l-4 border-brand-500"
            : "text-stone-600 hover:bg-brand-50/60 hover:text-stone-900"
          }
        `}
      >
        <div
          className={`
            flex items-center justify-center
            ${collapsed ? "w-8 h-8" : "w-9 h-9"}
            rounded-md
            ${isActive ? "bg-brand-100 text-brand-700" : "bg-stone-100 text-stone-500"}
            transition-all duration-300
          `}
        >
          <Icon className="h-5 w-5" />
        </div>
        {!collapsed && (
          <span className="ml-3 text-sm font-medium">{item.name}</span>
        )}
      </NavLink>
    );
  };

  return (
    <aside
      className={`
        ${collapsed ? "w-16" : "w-64"}
        h-screen bg-white shadow-lg border-r border-stone-200
        relative flex flex-col transition-all duration-300 ease-in-out
      `}
    >
      {/* Toggle button */}
      <div className={`flex justify-end px-2 ${collapsed ? "mb-4" : "mb-6"}`}>
        <button
          onClick={() => setCollapsed(!collapsed)}
          className={`
            flex items-center justify-center
            w-9 h-9 rounded-lg
            bg-stone-100 hover:bg-brand-100
            transition-all duration-300 ease-in-out
            shadow-sm hover:shadow-md
            ${collapsed ? "ml-auto" : "mr-auto"}
          `}
        >
          {collapsed ? (
            <ChevronRightIcon className="h-4 w-4 text-stone-600" />
          ) : (
            <ChevronLeftIcon className="h-4 w-4 text-stone-600" />
          )}
        </button>
      </div>

      {/* Logo */}
      <div
        className={`flex items-center mb-5 transition-all duration-300 ${collapsed ? "justify-center px-0" : "gap-3 px-5"
          }`}
      >
        <img
          src="/logo-trong-dong.svg"
          alt="HDDhistory"
          className={`shrink-0 transition-all duration-300 ${collapsed ? "w-9 h-9" : "w-11 h-11"}`}
        />
        {!collapsed && (
          <div className="min-w-0 leading-tight">
            <div className="font-display text-lg font-bold tracking-tight text-brand-900">
              HDDhistory
            </div>
            <div className="text-xs font-medium text-brand-700/80">
              Trang quản trị
            </div>
          </div>
        )}
      </div>

      {/* Grouped menu */}
      <nav className="flex-1 min-h-0 overflow-y-auto px-2 pb-24">
        {menuGroups.map((group, groupIndex) => {
          const isOpen = openGroups[group.title];
          return (
            <div key={group.title} className={groupIndex > 0 ? "mt-3" : ""}>
              {collapsed ? (
                // Collapsed: no headers — separate groups with a thin divider.
                groupIndex > 0 && <div className="mx-2 mb-2 border-t border-stone-100" />
              ) : (
                <button
                  onClick={() => toggleGroup(group.title)}
                  className="flex items-center justify-between w-full px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-stone-400 hover:text-brand-700 transition-colors"
                >
                  <span>{group.title}</span>
                  <ChevronDownIcon
                    className={`h-3.5 w-3.5 transition-transform duration-200 ${isOpen ? "" : "-rotate-90"
                      }`}
                  />
                </button>
              )}

              {(collapsed || isOpen) && (
                <div className="space-y-0.5">{group.items.map(renderItem)}</div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Settings */}
      <div className="absolute bottom-0 left-0 right-0 z-20 border-t border-stone-200 bg-white px-4 py-1.5">
        <NavLink
          to="/settings"
          title={collapsed ? "Setting" : undefined}
          className={`
            flex items-center
            ${collapsed ? "justify-center" : "justify-start"}
            px-4 py-1.5 my-0.5 rounded-xl
            transition-all duration-300 ease-in-out
            text-stone-700 hover:bg-brand-50 hover:text-brand-900
          `}
        >
          <Cog6ToothIcon className="h-6 w-6" />
          {!collapsed && <span className="ml-2">Setting</span>}
        </NavLink>
      </div>
    </aside>
  );
}
