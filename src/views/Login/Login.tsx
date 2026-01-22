import React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Login, LoginModel } from '@tencentcloud/uikit-base-widget-react';
import { STORAGE_KEYS } from '@/constants';
import { UserInfo } from '@/types';
import styles from './Login.module.scss';

const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const handleLogin = (userInfo: UserInfo) => {
    sessionStorage.setItem(STORAGE_KEYS.USER_INFO, JSON.stringify(userInfo));
    const from = searchParams.get('from') || '/';
    navigate(from, { replace: true });
  };

  return (
    <div className={styles.login}>
      <div className={styles.login__bg}>
        <Login
          SDKAppID={1400704311}
          model={LoginModel.phone}
          onLoginCallback={handleLogin}
        />
      </div>
    </div>
  );
};

export default LoginPage;
