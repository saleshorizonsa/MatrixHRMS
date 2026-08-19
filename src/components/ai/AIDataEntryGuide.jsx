import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useTranslation } from '@/components/TranslationContext';
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Send, Lightbulb, ArrowRight } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { createPageUrl } from "@/utils";
import { Link } from "react-router-dom";

export default function AIDataEntryGuide() {
  const { t, language } = useTranslation();
  const isRTL = language === 'ar';

  const [query, setQuery] = useState('');
  const [response, setResponse] = useState(null);
  const [loading, setLoading] = useState(false);

  const exampleQueries = [
    language === 'ar' ? 'أريد تسجيل إجازة لموظف' : 'I want to request leave for an employee',
    language === 'ar' ? 'كيف أضيف موظف جديد؟' : 'How do I add a new employee?',
    language === 'ar' ? 'أين أعالج الرواتب؟' : 'Where do I process payroll?',
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    
    setLoading(true);
    setResponse(null);
    try {
      const result = await base44.functions.invoke('aiDataEntryGuide', { query });
      setResponse(result.data);
    } catch (error) {
      console.error("Error calling AI Data Entry Guide:", error);
      setResponse({
        page_name: null,
        page_url: null,
        guidance: language === 'ar' 
          ? 'حدث خطأ أثناء معالجة طلبك. الرجاء المحاولة مرة أخرى.' 
          : 'An error occurred. Please try again.'
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="border-0 shadow-lg">
      <CardHeader className="border-b border-slate-100 bg-gradient-to-r from-purple-50 to-white">
        <CardTitle className={isRTL ? 'text-right' : ''}>
          {language === 'ar' ? 'مساعد إدخال البيانات الذكي' : 'Smart Data Entry Guide'}
        </CardTitle>
        <CardDescription className={isRTL ? 'text-right' : ''}>
          {language === 'ar' 
            ? 'اسألني عن كيفية القيام بأي مهمة في النظام، وسأوجهك إلى الصفحة الصحيحة.' 
            : 'Ask me how to perform any task in the system, and I\'ll guide you to the right page.'}
        </CardDescription>
      </CardHeader>
      <CardContent className="p-6 space-y-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className={`flex items-center gap-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
            <Input
              type="text"
              placeholder={language === 'ar' ? 'مثال: كيف يمكنني إضافة قسم جديد؟' : 'Example: How do I add a new department?'}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className={`flex-1 text-base ${isRTL ? 'text-right' : ''}`}
            />
            <Button type="submit" disabled={loading} className="bg-purple-600 hover:bg-purple-700">
              {loading ? (
                <span className="animate-spin">⏳</span>
              ) : (
                <Send className="w-4 h-4" />
              )}
            </Button>
          </div>

          {/* Example queries */}
          <div className={`space-y-2 ${isRTL ? 'text-right' : ''}`}>
            <p className="text-xs font-semibold text-slate-500 uppercase">
              {language === 'ar' ? 'أمثلة:' : 'Try these examples:'}
            </p>
            <div className="flex flex-wrap gap-2">
              {exampleQueries.map((example, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setQuery(example)}
                  className="text-xs px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 rounded-full transition-colors"
                >
                  {example}
                </button>
              ))}
            </div>
          </div>
        </form>

        {response && (
          <div className="p-4 rounded-lg bg-gradient-to-r from-purple-50 to-blue-50 border-2 border-purple-200">
            <div className={`flex items-start gap-3 ${isRTL ? 'flex-row-reverse' : ''}`}>
              <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-purple-600 to-blue-600 flex items-center justify-center flex-shrink-0">
                <Lightbulb className="w-5 h-5 text-white" />
              </div>
              <div className={`flex-1 ${isRTL ? 'text-right' : ''}`}>
                <p className="text-sm font-semibold text-purple-900 mb-2">
                  {language === 'ar' ? '💡 إرشادات الذكاء الاصطناعي' : '💡 AI Guidance'}
                </p>
                <p className="text-sm text-slate-700 mb-3">{response.guidance}</p>
                {response.page_url && response.page_url !== 'null' && response.page_name && (
                  <Link 
                    to={createPageUrl(response.page_url)} 
                    className={`inline-flex items-center gap-2 px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg font-medium text-sm transition-all shadow-md hover:shadow-lg ${isRTL ? 'flex-row-reverse' : ''}`}
                  >
                    <span>{language === 'ar' ? 'انتقل إلى ' : 'Go to '}{response.page_name}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                )}
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}