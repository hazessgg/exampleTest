import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Card } from '../components/ui';

export default function NotFoundPage() {
  return (
    <div className="grid min-h-[70vh] place-items-center">
      <Card className="max-w-lg text-center">
        <div className="text-6xl font-bold text-brand-100">404</div>
        <h1 className="mt-2 text-2xl font-bold text-navy-800">Không tìm thấy trang</h1>
        <p className="mt-2 text-sm text-slate-500">Đường dẫn có thể đã thay đổi hoặc bạn không có quyền truy cập.</p>
        <Link to="/" className="nbk-button nbk-button-primary mt-5"><ArrowLeft size={17} /> Về trang chủ</Link>
      </Card>
    </div>
  );
}
