describe('Registration Flow', () => {
  beforeEach(() => {
    // Mock the API register request 
    cy.intercept('POST', '**/admin/auth/register', {
      statusCode: 200,
      body: {
        userId: 'mock-user-id' // Or whatever your register endpoint returns
      }
    }).as('registerRequest');

    // Mock the subsequent API login request (since Register.jsx auto-logins)
    cy.intercept('POST', '**/admin/auth/login', {
      statusCode: 200,
      body: {
        token: 'mocked-registration-token' 
      }
    }).as('loginRequest');
    
    // Visit the register page
    cy.visit('/register');
  });

  it('should display the registration form', () => {
    cy.get('h2').should('contain', 'Create a new account');
    cy.get('input[name="email"]').should('be.visible');
    cy.get('input[name="name"]').should('be.visible');
    cy.get('input[name="password"]').should('be.visible');
    cy.get('input[name="confirmPassword"]').should('be.visible');
    cy.get('button[type="submit"]').should('contain', 'Create account');
    cy.contains('sign in to your existing account').should('have.attr', 'href', '/login');
  });

  it('should show an error if passwords do not match', () => {
    cy.get('input[name="email"]').type('test@example.com');
    cy.get('input[name="name"]').type('Test User');
    cy.get('input[name="password"]').type('password123');
    cy.get('input[name="confirmPassword"]').type('password456');
    cy.get('button[type="submit"]').click();

    // Check for the specific error message related to password mismatch
    cy.get('.text-red-500') 
      .should('be.visible')
      .and('contain', "Passwords don't match");
      
    // Ensure the user stays on the register page
    cy.url().should('include', '/register');
    // Ensure no API calls were made
    cy.get('@registerRequest.all').should('have.length', 0);
    cy.get('@loginRequest.all').should('have.length', 0);
  });

  it('should show an API error message on failed registration', () => {
    // Override the register intercept for failure
    cy.intercept('POST', '**/admin/auth/register', {
      statusCode: 400,
      body: {
        error: 'Email is already registered'
      }
    }).as('failedRegisterRequest');

    cy.get('input[name="email"]').type('existing@example.com');
    cy.get('input[name="name"]').type('Test User');
    cy.get('input[name="password"]').type('password123');
    cy.get('input[name="confirmPassword"]').type('password123');
    cy.get('button[type="submit"]').click();

    cy.wait('@failedRegisterRequest');

    cy.get('.text-red-500')
      .should('be.visible')
      .and('contain', 'Email is already registered');
      
    cy.url().should('include', '/register');
    cy.get('@loginRequest.all').should('have.length', 0); // Login shouldn't be called
  });
  
   it('should show an API error message on failed auto-login after registration', () => {
    // Let registration succeed, but fail the login
    cy.intercept('POST', '**/admin/auth/login', {
      statusCode: 500,
      body: {
        error: 'Internal Server Error during login'
      }
    }).as('failedLoginRequest');

    cy.get('input[name="email"]').type('newuser@example.com');
    cy.get('input[name="name"]').type('New User');
    cy.get('input[name="password"]').type('password123');
    cy.get('input[name="confirmPassword"]').type('password123');
    cy.get('button[type="submit"]').click();

    cy.wait('@registerRequest'); // Wait for registration first
    cy.wait('@failedLoginRequest'); // Then wait for the failed login

    cy.get('.text-red-500')
      .should('be.visible')
      .and('contain', 'Internal Server Error during login'); // Or the specific error message
      
    cy.url().should('include', '/register');
  });

  it('should register successfully, auto-login, and redirect to dashboard', () => {
    const userEmail = 'new.success.user@example.com';
    const userName = 'Success User';
    const userPassword = 'password123';
    
    cy.get('input[name="email"]').type(userEmail);
    cy.get('input[name="name"]').type(userName);
    cy.get('input[name="password"]').type(userPassword);
    cy.get('input[name="confirmPassword"]').type(userPassword);
    cy.get('button[type="submit"]').click();

    // Wait for both requests
    cy.wait('@registerRequest').then((interception) => {
        expect(interception.request.body.email).to.equal(userEmail);
        expect(interception.request.body.name).to.equal(userName);
    });
    cy.wait('@loginRequest').then((interception) => {
        expect(interception.request.body.email).to.equal(userEmail);
    });

    // Check for redirection
    cy.url().should('not.include', '/register');
    cy.url().should('include', '/dashboard');

    // Check local storage or other auth indicators
    cy.window().its('localStorage.token').should('eq', 'mocked-registration-token');
  });

  it('should navigate to the login page when the link is clicked', () => {
    cy.contains('sign in to your existing account').click();
    cy.url().should('include', '/login');
  });
}); 